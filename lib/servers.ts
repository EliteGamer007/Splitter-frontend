export const servers = [
  {
    name: 'splitter-1',
    category: 'Primary server',
    location: new URL(process.env.NEXT_PUBLIC_INSTANCE_1_URL || process.env.NEXT_PUBLIC_API_URL || 'https://splitter-m0kv.onrender.com').host,
  },
  ...(process.env.NEXT_PUBLIC_INSTANCE_2_URL?.trim() ? [{
    name: 'splitter-2',
    category: 'Federation server',
    location: new URL(process.env.NEXT_PUBLIC_INSTANCE_2_URL.trim()).host,
  }] : []),
];
