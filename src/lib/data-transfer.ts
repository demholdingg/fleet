import { Unzip, UnzipInflate, UnzipPassThrough } from "fflate";
import { defaultRule } from "./rules";
import type { ImportedData } from "./store";
import {
  CATEGORIES,
  CITIES,
  DOC_TYPES,
  EXPENSE_CATEGORIES,
  INCIDENT_STATUSES,
  INCIDENT_TYPES,
  PROJECTS,
  STATUSES,
  WORKSHOP_TYPES,
  projectOf,
  type Contract,
  type Expense,
  type Incident,
  type ServiceRecord,
  type Vehicle,
  type VehicleDocument,
} from "./types";
import type { Cell, Sheet } from "./xlsx";

export const DATA_IMPORTS = [
  { key: "vehicles", title: "Kendaraan", filename: "kendaraan" },
  { key: "services", title: "Riwayat servis", filename: "riwayat-servis" },
  { key: "contracts", title: "Kontrak", filename: "kontrak" },
  { key: "documents", title: "Dokumen", filename: "dokumen" },
  { key: "incidents", title: "Insiden", filename: "insiden" },
  { key: "expenses", title: "Biaya", filename: "biaya" },
] as const;

export type DataImportKey = (typeof DATA_IMPORTS)[number]["key"];

const COLUMNS: Record<DataImportKey, string[]> = {
  vehicles: [
    "Nomor polisi", "Model", "Tahun", "Kota", "Proyek", "Kategori", "Status", "Odometer (km)",
    "Unit pengguna", "No rangka", "No mesin", "Warna", "Servis terakhir (tanggal)",
    "Servis terakhir (km)", "Jadwal servis (km)", "Segera servis (km)",
    "Jadwal servis (bulan)", "Segera servis (bulan)", "Jatuh tempo pajak",
    "Biaya pajak (Rp)", "Angsuran bulanan (Rp)", "Akhir angsuran (yyyy-mm)",
  ],
  services: ["Nomor polisi", "Tanggal", "Odometer (km)", "Jenis servis", "Bengkel", "Tipe bengkel", "Biaya (Rp)", "Catatan"],
  contracts: ["Nomor polisi", "Nomor kontrak", "Klien", "Mulai", "Berakhir", "Tarif bulanan (Rp)", "Batas km/bulan"],
  documents: ["Nomor polisi", "Jenis dokumen", "Nomor dokumen", "Pemegang", "Berlaku sampai", "Tautan scan"],
  incidents: ["Nomor polisi", "Tanggal", "Jenis", "Uraian", "Status", "Biaya (Rp)", "Klaim asuransi", "Tanggal selesai"],
  expenses: ["Nomor polisi", "Tanggal", "Kategori", "Odometer (km)", "Jumlah (Rp)", "Catatan"],
};

const optionalColumns: Record<DataImportKey, string[]> = {
  vehicles: [
    "Proyek", "No rangka", "No mesin", "Warna", "Servis terakhir (tanggal)", "Servis terakhir (km)",
    "Jadwal servis (km)", "Segera servis (km)", "Jadwal servis (bulan)", "Segera servis (bulan)",
    "Jatuh tempo pajak", "Biaya pajak (Rp)", "Angsuran bulanan (Rp)", "Akhir angsuran (yyyy-mm)",
  ],
  services: ["Jenis servis", "Tipe bengkel", "Biaya (Rp)", "Catatan"],
  contracts: ["Batas km/bulan"],
  documents: ["Pemegang", "Tautan scan"],
  incidents: ["Status", "Biaya (Rp)", "Klaim asuransi", "Tanggal selesai"],
  expenses: ["Odometer (km)", "Catatan"],
};

const MAX_FILE_SIZE = 15 * 1024 * 1024;
const MAX_EXPANDED_SIZE = 30 * 1024 * 1024;
const MAX_ENTRY_SIZE = 8 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 100;
const MAX_ROWS = 20_000;

const decoder = new TextDecoder();

function readWorkbookEntries(bytes: Uint8Array) {
  return new Promise<Map<string, Uint8Array>>((resolve, reject) => {
    const entries = new Map<string, Uint8Array>();
    let active = 0;
    let expanded = 0;
    let seen = 0;
    let archiveFinished = false;
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const finishIfReady = () => {
      if (!settled && archiveFinished && active === 0) {
        settled = true;
        resolve(entries);
      }
    };
    const unzip = new Unzip((file) => {
      seen += 1;
      if (seen > MAX_ZIP_ENTRIES) {
        fail(new Error("Workbook memiliki terlalu banyak bagian."));
        return;
      }
      const relevant =
        file.name === "xl/workbook.xml" ||
        file.name === "xl/_rels/workbook.xml.rels" ||
        file.name === "xl/sharedStrings.xml" ||
        /^xl\/worksheets\/sheet\d+\.xml$/.test(file.name);
      if (!relevant) return;
      if (file.originalSize !== undefined && file.originalSize > MAX_ENTRY_SIZE) {
        fail(new Error("Salah satu bagian workbook terlalu besar."));
        return;
      }
      active += 1;
      const chunks: Uint8Array[] = [];
      let size = 0;
      file.ondata = (error, chunk, final) => {
        if (error) {
          fail(new Error("File Excel rusak atau tidak dapat dibaca."));
          return;
        }
        size += chunk.length;
        expanded += chunk.length;
        if (size > MAX_ENTRY_SIZE || expanded > MAX_EXPANDED_SIZE) {
          file.terminate();
          fail(new Error("Isi workbook melebihi batas ukuran yang diizinkan."));
          return;
        }
        chunks.push(chunk);
        if (final) {
          const output = new Uint8Array(size);
          let offset = 0;
          for (const part of chunks) {
            output.set(part, offset);
            offset += part.length;
          }
          entries.set(file.name, output);
          active -= 1;
          finishIfReady();
        }
      };
      try {
        file.start();
      } catch {
        fail(new Error("Format kompresi workbook tidak didukung."));
      }
    });
    unzip.register(UnzipInflate);
    unzip.register(UnzipPassThrough);
    try {
      unzip.push(bytes, true);
      archiveFinished = true;
      finishIfReady();
    } catch {
      fail(new Error("File bukan workbook Excel yang valid."));
    }
  });
}

function parseXml(data: Uint8Array, label: string) {
  const source = decoder.decode(data);
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error(`Bagian ${label} tidak valid.`);
  const document = new DOMParser().parseFromString(source, "application/xml");
  if (document.getElementsByTagName("parsererror").length) throw new Error(`Bagian ${label} tidak valid.`);
  return document;
}

const xmlElements = (doc: Document | Element, name: string) => Array.from(doc.getElementsByTagNameNS("*", name));
const xmlAttr = (node: Element, name: string) => node.getAttribute(name) ?? "";

function columnIndex(reference: string) {
  const letters = reference.match(/^[A-Z]+/i)?.[0]?.toUpperCase();
  if (!letters) throw new Error("Ada sel dengan referensi kolom tidak valid.");
  let index = 0;
  for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

function normalizeSheetPath(target: string) {
  const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(path)) {
    throw new Error("Workbook harus memiliki lembar kerja Excel standar.");
  }
  return path;
}

export async function readExcelRows(file: File): Promise<unknown[][]> {
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw new Error("Pilih file Excel berformat .xlsx.");
  if (!file.size || file.size > MAX_FILE_SIZE) throw new Error("Ukuran file Excel harus di bawah 15 MB.");
  const entries = await readWorkbookEntries(new Uint8Array(await file.arrayBuffer()));
  const workbookData = entries.get("xl/workbook.xml");
  const relationsData = entries.get("xl/_rels/workbook.xml.rels");
  if (!workbookData || !relationsData) throw new Error("Struktur workbook Excel tidak lengkap.");

  const workbook = parseXml(workbookData, "workbook");
  const relations = parseXml(relationsData, "relasi");
  const firstSheet = xmlElements(workbook, "sheet")[0];
  if (!firstSheet) throw new Error("Workbook tidak memiliki lembar data.");
  const relationshipId = firstSheet.getAttributeNS(
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "id",
  ) ?? xmlAttr(firstSheet, "r:id");
  const relation = xmlElements(relations, "Relationship").find((item) => xmlAttr(item, "Id") === relationshipId);
  if (!relation) throw new Error("Lembar data workbook tidak dapat ditemukan.");
  const sheetPath = normalizeSheetPath(xmlAttr(relation, "Target"));
  const sheetData = entries.get(sheetPath);
  if (!sheetData) throw new Error("Isi lembar data tidak ditemukan.");
  const sharedStrings = entries.get("xl/sharedStrings.xml");
  const shared = sharedStrings
    ? xmlElements(parseXml(sharedStrings, "shared strings"), "si").map((item) =>
        xmlElements(item, "t").map((text) => text.textContent ?? "").join(""),
      )
    : [];
  const sheet = parseXml(sheetData, "lembar data");
  const rows = xmlElements(sheet, "row");
  if (rows.length > MAX_ROWS + 1) throw new Error(`Workbook melebihi batas ${MAX_ROWS.toLocaleString("id-ID")} baris.`);
  return rows.map((row) => {
    const result: unknown[] = [];
    for (const cell of xmlElements(row, "c")) {
      const index = columnIndex(xmlAttr(cell, "r"));
      if (index >= 100) throw new Error("Workbook tidak boleh memiliki lebih dari 100 kolom.");
      const type = xmlAttr(cell, "t");
      const value = xmlElements(cell, "v")[0]?.textContent ?? "";
      let parsed: unknown = value;
      if (type === "s") {
        const sharedIndex = Number(value);
        parsed = shared[sharedIndex] ?? "";
      } else if (type === "inlineStr") {
        parsed = xmlElements(cell, "t").map((text) => text.textContent ?? "").join("");
      } else if (type === "b") {
        parsed = value === "1";
      } else if (type === "n" || type === "") {
        parsed = value === "" ? "" : Number(value);
      }
      result[index] = parsed;
    }
    return result;
  });
}

function rowIsBlank(row: unknown[]) {
  return row.every((cell) => cell === undefined || cell === null || String(cell).trim() === "");
}

function text(value: unknown) {
  return value === undefined || value === null ? "" : String(value).trim();
}

function number(value: unknown, label: string, row: number, required = true) {
  if (value === undefined || value === null || text(value) === "") {
    if (!required) return 0;
    throw new Error(`${label} wajib diisi`);
  }
  if (typeof value === "number") {
    if (Number.isFinite(value) && value >= 0) return value;
  } else {
    const raw = text(value).replace(/[^\d,.-]/g, "");
    const lastSeparator = Math.max(raw.lastIndexOf("."), raw.lastIndexOf(","));
    const digitsAfter = raw.length - lastSeparator - 1;
    const normalized =
      lastSeparator >= 0 && digitsAfter > 0 && digitsAfter <= 2
        ? `${raw.slice(0, lastSeparator).replace(/[.,]/g, "")}.${raw.slice(lastSeparator + 1)}`
        : raw.replace(/[.,]/g, "");
    const parsed = Number(normalized);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  throw new Error(`${label} harus berupa angka nol atau lebih`);
}

function positiveNumber(value: unknown, label: string, row: number, fallback: number) {
  if (value === undefined || value === null || text(value) === "") return fallback;
  const parsed = number(value, label, row);
  if (parsed === 0) throw new Error(`${label} harus lebih besar dari 0`);
  return parsed;
}

function date(value: unknown, label: string, row: number, required = true) {
  if (value === undefined || value === null || text(value) === "") {
    if (!required) return "";
    throw new Error(`${label} wajib diisi`);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const day = Math.floor(value);
    const result = new Date(Date.UTC(1899, 11, 30 + day)).toISOString().slice(0, 10);
    if (day > 0 && day < 100_000) return result;
  }
  const raw = text(value);
  let match = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    const [, year, month, day] = match;
    const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    if (!Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) && new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso) return iso;
  }
  match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) {
    const [, day, month, year] = match;
    return date(`${year}-${month}-${day}`, label, row, required);
  }
  throw new Error(`${label} harus berformat tanggal Excel atau yyyy-mm-dd`);
}

function enumValue<const T extends readonly string[]>(value: unknown, values: T, label: string, row: number): T[number] {
  const raw = text(value);
  const result = values.find((item) => item.toLowerCase() === raw.toLowerCase());
  if (!result) throw new Error(`${label} harus salah satu dari: ${values.join(", ")}`);
  return result;
}

function bool(value: unknown, label: string) {
  const raw = text(value).toLowerCase();
  if (["ya", "yes", "true", "1"].includes(raw)) return true;
  if (["tidak", "no", "false", "0", ""].includes(raw)) return false;
  throw new Error(`${label} harus diisi Ya atau Tidak`);
}

function makeHeaderMap(rows: unknown[][], key: DataImportKey) {
  const headerRow = rows.findIndex((row) => !rowIsBlank(row));
  if (headerRow < 0) throw new Error("Lembar kerja kosong.");
  const headers = rows[headerRow].map((cell) => text(cell));
  const index = new Map(headers.map((header, i) => [header.toLowerCase(), i]));
  const missing = COLUMNS[key].filter(
    (column) => !optionalColumns[key].includes(column) && !index.has(column.toLowerCase()),
  );
  if (missing.length) {
    throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(", ")}. Unduh template untuk format yang benar.`);
  }
  return { headerRow, index };
}

function valueAt(row: unknown[], index: Map<string, number>, column: string) {
  const position = index.get(column.toLowerCase());
  return position === undefined ? "" : row[position];
}

function requireText(value: unknown, label: string) {
  const result = text(value);
  if (!result) throw new Error(`${label} wajib diisi`);
  return result;
}

function vehicleFor(row: unknown[], index: Map<string, number>, vehicles: Vehicle[]) {
  const plate = requireText(valueAt(row, index, "Nomor polisi"), "Nomor polisi").toUpperCase();
  const vehicle = vehicles.find((item) => item.plate.trim().toUpperCase() === plate);
  if (!vehicle) throw new Error(`kendaraan dengan nomor polisi ${plate} tidak ditemukan`);
  return vehicle;
}

function parseRow<T>(
  rows: unknown[][],
  headerRow: number,
  index: Map<string, number>,
  parse: (row: unknown[], rowNumber: number) => T,
) {
  const output: T[] = [];
  const errors: string[] = [];
  for (let i = headerRow + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || rowIsBlank(row)) continue;
    try {
      output.push(parse(row, i + 1));
    } catch (error) {
      errors.push(`Baris ${i + 1}: ${error instanceof Error ? error.message : "data tidak valid"}`);
      if (errors.length >= 8) break;
    }
  }
  if (errors.length) {
    throw new Error(`Impor dibatalkan; tidak ada data yang ditambahkan.\n${errors.join("\n")}`);
  }
  if (!output.length) throw new Error("Tidak ada baris data untuk diimpor.");
  return output;
}

export function parseImportRows(
  key: DataImportKey,
  rows: unknown[][],
  vehicles: Vehicle[],
): ImportedData {
  const { headerRow, index } = makeHeaderMap(rows, key);
  switch (key) {
    case "vehicles": {
      const defaultsFor = (row: unknown[], rowNumber: number) => {
        const city = enumValue(valueAt(row, index, "Kota"), CITIES, "Kota", rowNumber);
        const projectRaw = text(valueAt(row, index, "Proyek"));
        const project = projectRaw
          ? enumValue(projectRaw, PROJECTS, "Proyek", rowNumber)
          : projectOf(city);
        const category = enumValue(valueAt(row, index, "Kategori"), CATEGORIES, "Kategori", rowNumber);
        return { city, project, category, rule: defaultRule(project, category, city) };
      };
      const duplicates = new Set(vehicles.map((vehicle) => vehicle.plate.trim().toUpperCase()));
      const importedPlates = new Set<string>();
      const data = parseRow(rows, headerRow, index, (row, rowNumber): Omit<Vehicle, "id"> => {
        const plate = requireText(valueAt(row, index, "Nomor polisi"), "Nomor polisi").toUpperCase();
        if (duplicates.has(plate) || importedPlates.has(plate)) throw new Error(`nomor polisi ${plate} sudah terdaftar`);
        importedPlates.add(plate);
        const { city, project, category, rule } = defaultsFor(row, rowNumber);
        const lastServiceDate = date(valueAt(row, index, "Servis terakhir (tanggal)"), "Servis terakhir", rowNumber, false);
        const year = number(valueAt(row, index, "Tahun"), "Tahun", rowNumber);
        if (!Number.isInteger(year) || year < 1900 || year > 2200) {
          throw new Error("Tahun kendaraan harus berupa bilangan bulat yang valid");
        }
        return {
          plate,
          model: requireText(valueAt(row, index, "Model"), "Model"),
          year,
          city,
          project,
          category,
          status: enumValue(valueAt(row, index, "Status"), STATUSES, "Status", rowNumber),
          odometer: number(valueAt(row, index, "Odometer (km)"), "Odometer", rowNumber),
          pic: requireText(valueAt(row, index, "Unit pengguna"), "Unit pengguna"),
          vin: text(valueAt(row, index, "No rangka")) || undefined,
          engineNo: text(valueAt(row, index, "No mesin")) || undefined,
          color: text(valueAt(row, index, "Warna")) || undefined,
          lastServiceDate,
          lastServiceKm: number(valueAt(row, index, "Servis terakhir (km)"), "Servis terakhir (km)", rowNumber, false),
          intervalKm: positiveNumber(valueAt(row, index, "Jadwal servis (km)"), "Jadwal servis (km)", rowNumber, rule.intervalKm),
          limitKm: positiveNumber(valueAt(row, index, "Segera servis (km)"), "Segera servis (km)", rowNumber, rule.limitKm),
          intervalMonths: number(valueAt(row, index, "Jadwal servis (bulan)"), "Jadwal servis (bulan)", rowNumber, false) || rule.intervalMonths,
          limitMonths: number(valueAt(row, index, "Segera servis (bulan)"), "Segera servis (bulan)", rowNumber, false) || rule.limitMonths,
          taxDate: date(valueAt(row, index, "Jatuh tempo pajak"), "Jatuh tempo pajak", rowNumber, false),
          taxCost: number(valueAt(row, index, "Biaya pajak (Rp)"), "Biaya pajak", rowNumber, false) || undefined,
          installment: number(valueAt(row, index, "Angsuran bulanan (Rp)"), "Angsuran bulanan", rowNumber, false) || undefined,
          installmentEnd: (() => {
            const value = text(valueAt(row, index, "Akhir angsuran (yyyy-mm)"));
            if (value && !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
              throw new Error("Akhir angsuran harus berformat yyyy-mm");
            }
            return value || undefined;
          })(),
        };
      });
      return { vehicles: data };
    }
    case "services":
      return {
        services: parseRow(rows, headerRow, index, (row, rowNumber): Omit<ServiceRecord, "id"> => ({
          vehicleId: vehicleFor(row, index, vehicles).id,
          date: date(valueAt(row, index, "Tanggal"), "Tanggal", rowNumber),
          km: number(valueAt(row, index, "Odometer (km)"), "Odometer", rowNumber),
          kind: text(valueAt(row, index, "Jenis servis")) || "Servis Rutin",
          workshop: requireText(valueAt(row, index, "Bengkel"), "Bengkel"),
          workshopType: text(valueAt(row, index, "Tipe bengkel"))
            ? enumValue(valueAt(row, index, "Tipe bengkel"), WORKSHOP_TYPES, "Tipe bengkel", rowNumber)
            : undefined,
          cost: number(valueAt(row, index, "Biaya (Rp)"), "Biaya", rowNumber, false),
          notes: text(valueAt(row, index, "Catatan")),
        })),
      };
    case "contracts":
      return {
        contracts: parseRow(rows, headerRow, index, (row, rowNumber): Omit<Contract, "id"> => {
          const start = date(valueAt(row, index, "Mulai"), "Mulai", rowNumber);
          const end = date(valueAt(row, index, "Berakhir"), "Berakhir", rowNumber);
          if (end < start) throw new Error("Tanggal berakhir tidak boleh sebelum tanggal mulai");
          return {
            vehicleId: vehicleFor(row, index, vehicles).id,
            contractNo: requireText(valueAt(row, index, "Nomor kontrak"), "Nomor kontrak"),
            client: requireText(valueAt(row, index, "Klien"), "Klien"),
            start,
            end,
            monthlyRate: number(valueAt(row, index, "Tarif bulanan (Rp)"), "Tarif bulanan", rowNumber),
            kmLimit: number(valueAt(row, index, "Batas km/bulan"), "Batas km/bulan", rowNumber, false),
          };
        }),
      };
    case "documents":
      return {
        documents: parseRow(rows, headerRow, index, (row, rowNumber): Omit<VehicleDocument, "id"> => ({
          vehicleId: vehicleFor(row, index, vehicles).id,
          type: enumValue(valueAt(row, index, "Jenis dokumen"), DOC_TYPES, "Jenis dokumen", rowNumber),
          number: requireText(valueAt(row, index, "Nomor dokumen"), "Nomor dokumen"),
          holder: text(valueAt(row, index, "Pemegang")),
          expiry: date(valueAt(row, index, "Berlaku sampai"), "Berlaku sampai", rowNumber),
          link: text(valueAt(row, index, "Tautan scan")),
        })),
      };
    case "incidents":
      return {
        incidents: parseRow(rows, headerRow, index, (row, rowNumber): Omit<Incident, "id"> => {
          const incidentDate = date(valueAt(row, index, "Tanggal"), "Tanggal", rowNumber);
          const status = text(valueAt(row, index, "Status"))
            ? enumValue(valueAt(row, index, "Status"), INCIDENT_STATUSES, "Status", rowNumber)
            : "Dilaporkan";
          const resolvedDate = date(valueAt(row, index, "Tanggal selesai"), "Tanggal selesai", rowNumber, false);
          return {
            vehicleId: vehicleFor(row, index, vehicles).id,
            date: incidentDate,
            type: enumValue(valueAt(row, index, "Jenis"), INCIDENT_TYPES, "Jenis", rowNumber),
            description: requireText(valueAt(row, index, "Uraian"), "Uraian"),
            status,
            cost: number(valueAt(row, index, "Biaya (Rp)"), "Biaya", rowNumber, false),
            insuranceClaim: bool(valueAt(row, index, "Klaim asuransi"), "Klaim asuransi"),
            resolvedDate: status === "Selesai" ? resolvedDate || incidentDate : undefined,
          };
        }),
      };
    case "expenses":
      return {
        expenses: parseRow(rows, headerRow, index, (row, rowNumber): Omit<Expense, "id"> => {
          const amount = number(valueAt(row, index, "Jumlah (Rp)"), "Jumlah", rowNumber);
          if (amount === 0) throw new Error("Jumlah harus lebih besar dari 0");
          return {
            vehicleId: vehicleFor(row, index, vehicles).id,
            date: date(valueAt(row, index, "Tanggal"), "Tanggal", rowNumber),
            category: enumValue(valueAt(row, index, "Kategori"), EXPENSE_CATEGORIES, "Kategori", rowNumber),
            km: number(valueAt(row, index, "Odometer (km)"), "Odometer", rowNumber, false),
            amount,
            notes: text(valueAt(row, index, "Catatan")),
          };
        }),
      };
  }
}

const dateCell = (value: string): Cell => value ? { v: value, fmt: "date" } : "";
const numberCell = (value: number | undefined): Cell => value ?? "";

export function exportSheet(key: DataImportKey, data: ImportedData, vehicles: Vehicle[] = []): Sheet {
  const rows: Cell[][] = [COLUMNS[key]];
  const plateOf = (vehicleId: string) => vehicles.find((vehicle) => vehicle.id === vehicleId)?.plate ?? "";
  switch (key) {
    case "vehicles":
      rows.push(...(data.vehicles ?? []).map((v): Cell[] => [
        v.plate, v.model, v.year, v.city, v.project, v.category, v.status, v.odometer, v.pic,
        v.vin ?? "", v.engineNo ?? "", v.color ?? "", dateCell(v.lastServiceDate), v.lastServiceKm,
        v.intervalKm, v.limitKm, v.intervalMonths, v.limitMonths, dateCell(v.taxDate),
        numberCell(v.taxCost), numberCell(v.installment), v.installmentEnd ?? "",
      ]));
      break;
    case "services":
      rows.push(...(data.services ?? []).map((s): Cell[] => [
        plateOf(s.vehicleId), dateCell(s.date), s.km, s.kind ?? "", s.workshop, s.workshopType ?? "", s.cost, s.notes,
      ]));
      break;
    case "contracts":
      rows.push(...(data.contracts ?? []).map((c): Cell[] => [
        plateOf(c.vehicleId), c.contractNo, c.client, dateCell(c.start), dateCell(c.end), c.monthlyRate, c.kmLimit,
      ]));
      break;
    case "documents":
      rows.push(...(data.documents ?? []).map((d): Cell[] => [
        plateOf(d.vehicleId), d.type, d.number, d.holder, dateCell(d.expiry), d.link,
      ]));
      break;
    case "incidents":
      rows.push(...(data.incidents ?? []).map((i): Cell[] => [
        plateOf(i.vehicleId), dateCell(i.date), i.type, i.description, i.status, i.cost, i.insuranceClaim ? "Ya" : "Tidak",
        dateCell(i.resolvedDate ?? ""),
      ]));
      break;
    case "expenses":
      rows.push(...(data.expenses ?? []).map((e): Cell[] => [
        plateOf(e.vehicleId), dateCell(e.date), e.category, e.km, e.amount, e.notes,
      ]));
      break;
  }
  return { name: DATA_IMPORTS.find((item) => item.key === key)?.title ?? key, rows, headerRow: 0 };
}

export function importCount(data: ImportedData) {
  return (
    (data.vehicles?.length ?? 0) + (data.services?.length ?? 0) + (data.contracts?.length ?? 0) +
    (data.documents?.length ?? 0) + (data.incidents?.length ?? 0) + (data.expenses?.length ?? 0)
  );
}
