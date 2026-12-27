// Kiemelések exportálása PDF-be. Az elrendezés a korábbi (fpdf2) exportot követi, mm-ben számolva.
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const MM = 72 / 25.4;
const PAGE = { w: 210, h: 297, margin: 10, bottom: 297 - 18 };
const PAD = 1; // cellán belüli margó

const hex = (n) => rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
const C = {
  primary: hex(0x5a7c65), primaryDark: hex(0x3d5a45), bg: hex(0xfaf9f7),
  accent: hex(0xc9a227), text: hex(0x3a3a3a), muted: hex(0x8c8c87),
};

const LETTER = 'A-ZÁÉÍÓÖŐÚÜŰa-záéíóöőúüű(\\[„';
const NUM_START = new RegExp(`^\\d{1,3}(?=[${LETTER}])`);
const NUM_AFTER_PUNCT = new RegExp(`([.!?”")\\]])\\d{1,3}(?=[${LETTER}])`, 'g');
const NUM_AFTER_SPACE = new RegExp(`\\s\\d{1,3}(?=[${LETTER}])`, 'g');

/** A böngészős kijelölés a versszámokat is a szövegbe olvasztja ("...legyen.17János..."), ezeket kiszedjük. */
export function stripVerseNumbers(text) {
  return (text ?? '').replace(NUM_START, '').replace(NUM_AFTER_PUNCT, '$1 ').replace(NUM_AFTER_SPACE, ' ').trim();
}

/** Sorokra tördelés; a túl hosszú szavakat karakterenként vágja. */
export function wrapText(text, maxWidth, widthOf) {
  const lines = [];
  for (const paragraph of text.replace(/\r/g, '').split('\n')) {
    let line = '';
    for (let word of paragraph.split(' ')) {
      if (line && widthOf(`${line} ${word}`) <= maxWidth) {
        line += ` ${word}`;
        continue;
      }
      if (line) lines.push({ text: line, last: false });
      while (widthOf(word) > maxWidth) {
        const chars = [...word];
        let n = chars.length - 1;
        while (n > 1 && widthOf(chars.slice(0, n).join('')) > maxWidth) n--;
        lines.push({ text: chars.slice(0, n).join(''), last: false });
        word = chars.slice(n).join('');
      }
      line = word;
    }
    lines.push({ text: line, last: true });
  }
  return lines;
}

export async function generateHighlightsPdf({ highlights, username, planName, startDate, today }, fontFiles) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [regular, bold, italic] = await Promise.all(
    [fontFiles.regular, fontFiles.bold, fontFiles.italic].map((f) => doc.embedFont(f, { subset: true })));

  let page;
  let y;
  const width = (s, font, size) => font.widthOfTextAtSize(s, size) / MM;
  const write = (s, x, top, h, font, size, color, target = page) =>
    target.drawText(s, {
      x: x * MM, y: (PAGE.h - (top + 0.5 * h)) * MM - 0.3 * size, font, size, color,
    });
  const line = (x1, y1, x2, y2, w, color) =>
    page.drawLine({
      start: { x: x1 * MM, y: (PAGE.h - y1) * MM }, end: { x: x2 * MM, y: (PAGE.h - y2) * MM },
      thickness: w * MM, color,
    });
  const centered = (s, top, h, font, size, color, target) =>
    write(s, (PAGE.w - width(s, font, size)) / 2, top, h, font, size, color, target);

  const newPage = () => {
    page = doc.addPage([PAGE.w * MM, PAGE.h * MM]);
    page.drawRectangle({ x: 0, y: 0, width: PAGE.w * MM, height: PAGE.h * MM, color: C.bg });
    const right = PAGE.w - PAGE.margin;
    write(planName, PAGE.margin + PAD, PAGE.margin, 6, regular, 7, C.muted);
    write(username, right - PAD - width(username, regular, 7), PAGE.margin, 6, regular, 7, C.muted);
    y = PAGE.margin + 6;
    line(PAGE.margin, y, right, y, 0.3, C.primary);
    y += 3;
  };
  const ensure = (h) => { if (y + h > PAGE.bottom) newPage(); };

  newPage();
  centered('Kiemeléseim', y, 10, bold, 14, C.primaryDark);
  y += 10;
  centered(`Exportálva: ${today.replaceAll('-', '. ')}.  ·  ${highlights.length} kiemelés`, y, 5, regular, 8, C.muted);
  y += 10;
  if (highlights.length === 0) centered('Nincsenek kiemelések.', y, 15, italic, 9, C.muted);

  const byDate = Map.groupBy(highlights, (h) => h.date);
  const x = 15;
  const w = 175;
  for (const date of [...byDate.keys()].sort()) {
    const day = Math.round((Date.parse(date) - Date.parse(startDate)) / 86400000) + 1;
    ensure(5);
    line(PAGE.margin, y, PAGE.margin, y + 5, 0.6, C.primary);
    write(day >= 1 && day <= 366 ? `${day}. nap  ·  ${date}` : date, 13 + PAD, y, 5, bold, 8.5, C.primaryDark);
    y += 6.5;

    for (const item of byDate.get(date)) {
      if (item.verse_ref) {
        ensure(4.5);
        write(item.verse_ref, x + PAD, y, 4.5, bold, 8, C.primary);
        y += 4.5;
      }
      const inner = w - 2 * PAD;
      const textWidth = (s) => width(s, regular, 8.5);
      for (const { text, last } of wrapText(`„${stripVerseNumbers(item.text)}”`, inner, textWidth)) {
        ensure(4.5);
        line(x, y, x, y + 4.5, 0.4, C.accent);
        const words = text.split(' ');
        if (last || words.length < 2) {
          write(text, x + PAD, y, 4.5, regular, 8.5, C.text);
        } else {
          // Sorkizárás
          const widths = words.map(textWidth);
          const gap = (inner - widths.reduce((a, b) => a + b, 0)) / (words.length - 1);
          let wx = x + PAD;
          words.forEach((word, i) => {
            write(word, wx, y, 4.5, regular, 8.5, C.text);
            wx += widths[i] + gap;
          });
        }
        y += 4.5;
      }
      y += 2;
    }
    y += 1.5;
  }

  const pages = doc.getPages();
  pages.forEach((p, i) => centered(`${i + 1} / ${pages.length}`, PAGE.h - 14, 8, regular, 7, C.muted, p));
  return doc.save();
}
