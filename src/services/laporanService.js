import { supabase } from '../lib/supabase';
import { getTodayWIB } from '../utils/format';

export const laporanService = {
  // Get data chart laporan dari database nyata sesuai filter periode
  async getChartData(filter = 'minggu') {
    const todayStr = getTodayWIB();
    const [ty, tm, td] = todayStr.split('-').map(Number);

    let startDate = todayStr;
    let endDate = todayStr;
    const baseDate = new Date(Date.UTC(ty, tm - 1, td));

    const toDateStr = (d) => {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      const day = String(d.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    if (filter === 'hari') {
      startDate = todayStr;
      endDate = todayStr;
    } else if (filter === 'minggu') {
      const dayOfWeek = baseDate.getUTCDay();
      const distanceToMonday = (dayOfWeek + 6) % 7;
      const monday = new Date(baseDate);
      monday.setUTCDate(baseDate.getUTCDate() - distanceToMonday);
      const sunday = new Date(monday);
      sunday.setUTCDate(monday.getUTCDate() + 6);
      startDate = toDateStr(monday);
      endDate = toDateStr(sunday);
    } else if (filter === 'bulan') {
      const first = new Date(Date.UTC(ty, tm - 1, 1));
      const last = new Date(Date.UTC(ty, tm, 0));
      startDate = toDateStr(first);
      endDate = toDateStr(last);
    } else if (filter === 'tahun') {
      startDate = `${ty}-01-01`;
      endDate = `${ty}-12-31`;
    }

    const { data: absensiData } = await supabase
      .from('absensi')
      .select('tanggal, status')
      .gte('tanggal', startDate)
      .lte('tanggal', endDate);

    const rows = absensiData || [];

    // 1. Pie chart berdasarkan filter periode aktif
    let hadir = 0, terlambat = 0, sakitIzin = 0, alpha = 0;
    rows.forEach((a) => {
      if (a.status === 'Hadir') hadir++;
      else if (a.status === 'Terlambat') terlambat++;
      else if (['Sakit', 'Izin', 'Cuti'].includes(a.status)) sakitIzin++;
      else if (a.status === 'Alpha') alpha++;
    });

    let pieData = [
      { name: 'Hadir', value: hadir },
      { name: 'Terlambat', value: terlambat },
      { name: 'Sakit/Izin', value: sakitIzin },
      { name: 'Alpha', value: alpha },
    ].filter((p) => p.value > 0);

    if (pieData.length === 0) {
      pieData = [{ name: 'Belum ada data', value: 1 }];
    }

    // 2. Tren kehadiran sesuai periode
    let series = [];
    const countBucket = (matches, name) => ({
      name,
      hadir: matches.filter((a) => a.status === 'Hadir').length,
      terlambat: matches.filter((a) => a.status === 'Terlambat').length,
      izin: matches.filter((a) => ['Izin', 'Sakit', 'Cuti'].includes(a.status)).length,
      alpha: matches.filter((a) => a.status === 'Alpha').length,
    });

    if (filter === 'hari') {
      series = [countBucket(rows, `Hari Ini (${todayStr})`)];
    } else if (filter === 'minggu') {
      const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
      const dayOfWeek = baseDate.getUTCDay();
      const distanceToMonday = (dayOfWeek + 6) % 7;
      const monday = new Date(baseDate);
      monday.setUTCDate(baseDate.getUTCDate() - distanceToMonday);

      series = days.map((name, i) => {
        const d = new Date(monday);
        d.setUTCDate(monday.getUTCDate() + i);
        const key = toDateStr(d);
        return countBucket(rows.filter((a) => a.tanggal === key), name);
      });
    } else if (filter === 'bulan') {
      const lastDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
      for (let day = 1; day <= lastDay; day++) {
        const key = `${ty}-${String(tm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        series.push(countBucket(rows.filter((a) => a.tanggal === key), String(day)));
      }
    } else if (filter === 'tahun') {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      series = months.map((name, i) => {
        const prefix = `${ty}-${String(i + 1).padStart(2, '0')}-`;
        return countBucket(rows.filter((a) => a.tanggal?.startsWith(prefix)), name);
      });
    }

    return {
      absensiData: series,
      pieData,
    };
  },
};
