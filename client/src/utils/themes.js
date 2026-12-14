export const NOTE_THEMES = {
  ivory: {
    label: 'Frosted Pearl',
    card: 'bg-white/72 border-white/85',
    tape: 'bg-[#CBD8E6]/65',
    dot: 'bg-[#FFFFFF] border-[#CBD5E1]',
    badge: 'bg-[#EEF3F8] text-[#334155]',
  },
  mint: {
    label: 'Sage Mist',
    card: 'bg-[#E5F6EE]/78 border-[#BFE7D5]/80',
    tape: 'bg-[#8FD2B5]/55',
    dot: 'bg-[#D6F2E5] border-[#82C9AC]',
    badge: 'bg-[#D3F0E2] text-[#175B4B]',
  },
  sky: {
    label: 'Azure Glass',
    card: 'bg-[#E6F1FC]/78 border-[#BED9F7]/80',
    tape: 'bg-[#93BEEF]/55',
    dot: 'bg-[#D8EBFC] border-[#8BB8ED]',
    badge: 'bg-[#D6E9FC] text-[#1E4E79]',
  },
  butter: {
    label: 'Sunlit Cream',
    card: 'bg-[#FEF6DC]/84 border-[#F5DF9F]/85',
    tape: 'bg-[#F0C969]/55',
    dot: 'bg-[#FDF0C4] border-[#E7C261]',
    badge: 'bg-[#FCECB8] text-[#7B560E]',
  },
  peach: {
    label: 'Warm Apricot',
    card: 'bg-[#FDECE4]/80 border-[#F6CBB8]/80',
    tape: 'bg-[#ECA282]/55',
    dot: 'bg-[#FBDED0] border-[#E59E7E]',
    badge: 'bg-[#FAD9CA] text-[#8E3F20]',
  },
  lavender: {
    label: 'Soft Iris',
    card: 'bg-[#EFEAFD]/78 border-[#D4C7F8]/80',
    tape: 'bg-[#B7A1F2]/55',
    dot: 'bg-[#E5DCFC] border-[#B199EF]',
    badge: 'bg-[#E3DAFC] text-[#4E348E]',
  },
};

export const DEFAULT_COURSES = ['General'];

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatShortTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}
