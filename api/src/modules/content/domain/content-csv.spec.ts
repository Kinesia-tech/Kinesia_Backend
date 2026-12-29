import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCsv, parseContentCsv } from './content-csv.js';

const HEADER = 'archivo,texto,tipo,categoria,movimiento';
const parse = (...lines: string[]) =>
  parseContentCsv([HEADER, ...lines].join('\n'));

describe('content CSV', () => {
  it('reads the published example without errors', () => {
    const file = new URL(
      '../../../../docs/content-import.example.csv',
      import.meta.url,
    );
    const { rows, errors } = parseContentCsv(decodeCsv(readFileSync(file)));
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toEqual({
      line: 2,
      file: 'letra_a.mp4',
      label: 'A',
      type: 'LETTER',
      category: 'Abecedario',
      motion: null,
    });
    expect(rows[5]).toMatchObject({
      label: 'Hola, ¿cómo estás?',
      type: 'PHRASE',
      motion: 'DYNAMIC',
    });
  });

  it('accepts what Excel writes: BOM, semicolons, CRLF and accents', () => {
    const { rows } = parseContentCsv(
      '\uFEFFMovimiento;Categoría;Archivo;Texto;Tipo\r\nEstático;Números;5.mp4;5;número\r\n\r\n;;;;\r\n',
    );
    expect(rows).toEqual([
      {
        line: 2,
        file: '5.mp4',
        label: '5',
        type: 'NUMBER',
        category: 'Números',
        motion: 'STATIC',
      },
    ]);
  });

  it('reads quotes, and counts lines like a spreadsheet', () => {
    const { rows } = parse(
      'a.mp4, "Di ""hola"", ya" ,FRASE,Frases,',
      '',
      'b.mp4,Hola,palabra,Saludos,',
    );
    expect(rows.map(({ line, label }) => [line, label])).toEqual([
      [2, 'Di "hola", ya'],
      [4, 'Hola'],
    ]);
  });

  it('says what is wrong with each row', () => {
    const { rows, errors } = parse(
      ',Hola,PALABRA,,',
      'a.mp4,Hola,VERBO,Saludos,RAPIDO',
      'a.mp4,Hola,PALABRA,Saludos,,sobra',
      'a.mp4',
    );
    expect(rows).toEqual([]);
    expect(errors.map((error) => error.line)).toEqual([2, 3, 4, 5]);
    expect(errors[0]?.message).toBe('falta archivo, categoria');
    expect(errors[1]?.message).toMatch(/el tipo debe ser.*el movimiento debe/);
    expect(errors[2]?.message).toMatch(/comillas/);
  });

  it('rejects a file that cannot be trusted', () => {
    expect(() => parseContentCsv('')).toThrow('Faltan columnas');
    expect(() => parseContentCsv('archivo,texto')).toThrow(
      'tipo, categoria, movimiento',
    );
    expect(() => parse('a.mp4,"Hola,PALABRA')).toThrow('comillas sin cerrar');
    // "Niño" in the encoding of Windows.
    expect(() => decodeCsv(Buffer.from('Ni\u00f1o', 'latin1'))).toThrow(
      'UTF-8',
    );
  });
});
