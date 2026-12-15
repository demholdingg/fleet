import type { Category, Project } from "./types";

/**
 * Aturan servis bawaan per proyek dan kategori kendaraan. Bisa diubah per unit di form kendaraan.
 * - P2B: mengikuti rumus sheet Master_Data_Service (motor 1.300 km untuk Jayapura/Merauke, 1.500 km kota lain,
 *   segera di 2.000 km; mobil jadwal 7.500 km, segera 8.000 km; waktu motor 2 bulan jadwal, 4 bulan segera,
 *   mobil 3 bulan jadwal).
 * - MMU: mengikuti Interval Service di Master Unit (motor 2.000 km, mobil 5.000 km). "Jadwal" diset 500 km
 *   sebelum batas sebagai peringatan dini. Angka ini asumsi dan bisa diubah per unit.
 */
export function defaultRule(project: Project, category: Category, city: string) {
  if (project === "Project P2B") {
    return category === "Motor"
      ? { intervalKm: city === "Jayapura" || city === "Merauke" ? 1300 : 1500, limitKm: 2000, intervalMonths: 2, limitMonths: 4 }
      : { intervalKm: 7500, limitKm: 8000, intervalMonths: 3, limitMonths: 0 };
  }
  const limit = category === "Motor" ? 2000 : 5000;
  return { intervalKm: limit - 500, limitKm: limit, intervalMonths: 0, limitMonths: 0 };
}

export const isMotorModel = (model: string) => /KLX|CRF|VERZA|FOX|CB150|NMAX|BEAT|VARIO/i.test(model);
