type CpuSpec = { cores: number; threads: number; year: number };

const spec = (cores: number, threads: number, year: number): CpuSpec => ({
  cores,
  threads,
  year,
});

// Physical cores and threads per socket, and the year the CPU came out. The
// auction feed has none of these.
const CPUS: Record<string, CpuSpec> = {
  'amd-epyc-7401p': spec(24, 48, 2_017),
  'amd-epyc-7502': spec(32, 64, 2_019),
  'amd-epyc-7502p': spec(32, 64, 2_019),
  'amd-epyc-9454p': spec(48, 96, 2_022),
  'amd-ryzen-5-3600': spec(6, 12, 2_019),
  'amd-ryzen-7-1700x': spec(8, 16, 2_017),
  'amd-ryzen-7-3700x': spec(8, 16, 2_019),
  'amd-ryzen-7-7700': spec(8, 16, 2_023),
  'amd-ryzen-7-pro-1700x': spec(8, 16, 2_017),
  'amd-ryzen-7-pro-8700ge': spec(8, 16, 2_024),
  'amd-ryzen-9-3900': spec(12, 24, 2_019),
  'amd-ryzen-9-5950x': spec(16, 32, 2_020),
  'amd-ryzen-9-7950x3d': spec(16, 32, 2_023),
  'amd-ryzen-threadripper-2950x': spec(16, 32, 2_018),
  'intel-core-i5-12500': spec(6, 12, 2_022),
  'intel-core-i5-13500': spec(14, 20, 2_023),
  'intel-core-i7-6700': spec(4, 8, 2_015),
  'intel-core-i7-6700k': spec(4, 8, 2_015),
  'intel-core-i7-7700': spec(4, 8, 2_017),
  'intel-core-i7-7700k': spec(4, 8, 2_017),
  'intel-core-i7-8700': spec(6, 12, 2_017),
  'intel-core-i7-8700k': spec(6, 12, 2_017),
  'intel-core-i9-9900k': spec(8, 16, 2_018),
  'intel-core-i9-10900k': spec(10, 20, 2_020),
  'intel-core-i9-12900k': spec(16, 24, 2_021),
  'intel-core-i9-13900': spec(24, 32, 2_023),
  'intel-xeon-e3-1245v5': spec(4, 8, 2_015),
  'intel-xeon-e3-1246v3': spec(4, 8, 2_014),
  'intel-xeon-e3-1270v3': spec(4, 8, 2_013),
  'intel-xeon-e3-1271v3': spec(4, 8, 2_014),
  'intel-xeon-e3-1275v5': spec(4, 8, 2_015),
  'intel-xeon-e3-1275v6': spec(4, 8, 2_017),
  'intel-xeon-e5-1650v2': spec(6, 12, 2_013),
  'intel-xeon-e5-1650v3': spec(6, 12, 2_014),
  'intel-xeon-e-2176g': spec(6, 12, 2_018),
  'intel-xeon-e-2276g': spec(6, 12, 2_019),
  'intel-xeon-gold-5412u': spec(24, 48, 2_023),
  'intel-xeon-w-2145': spec(8, 16, 2_017),
  'intel-xeon-w-2245': spec(8, 16, 2_019),
  'intel-xeon-w-2295': spec(18, 36, 2_019),
};

export const cpuSpec = (slug: string, sockets: number): CpuSpec | null => {
  const found = CPUS[slug];

  return found === undefined
    ? null
    : {
        cores: found.cores * sockets,
        threads: found.threads * sockets,
        year: found.year,
      };
};
