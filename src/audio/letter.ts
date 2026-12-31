// Each shortcut carries its opening line in the initial JS. The remaining
// MP3s share one download, retaining their original encoder delay and padding.
declare const __LETTER_DATA__: { url: string; cues: (string | [number, number])[] };

const { url, cues } = __LETTER_DATA__;
let bank: Promise<ArrayBuffer> | undefined;

export function preloadLetter() {
  return bank ??= fetch(url).then(res => {
    if (!res.ok) throw new Error('Narration unavailable');
    return res.arrayBuffer();
  }).catch(error => { bank = undefined; throw error; });
}

export async function letterBytes(index: number) {
  const cue = cues[index];
  if (typeof cue === 'string') {
    const binary = atob(cue);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }
  const [start, end] = cue;
  // decodeAudioData detaches the input. Give each decoder a fresh slice.
  return (await preloadLetter()).slice(start, end);
}
