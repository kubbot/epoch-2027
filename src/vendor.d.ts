declare module 'lz-string' {
  const LZString: {
    compressToEncodedURIComponent(input: string): string;
    decompressFromEncodedURIComponent(input: string): string | null;
  };
  export default LZString;
}
declare module 'qrcode-generator' {
  interface QRCode {
    addData(data: string, mode?: string): void;
    make(): void;
    getModuleCount(): number;
    isDark(row: number, col: number): boolean;
  }
  const qrcode: (typeNumber: number, errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H') => QRCode;
  export default qrcode;
}
