import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { readShape } from '../song/chordShapes';
import { ShapeDrawing } from './ChordDiagram';

const fingers = (...frets: string[]) =>
  renderToStaticMarkup(createElement(ShapeDrawing, { name: 'C', shape: readShape('C', frets)! })).match(/<circle/g)?.length;

test('every finger is drawn, however far the shape stretches', () => {
  expect(fingers('x', '3', '2', '0', '1', '0')).toBe(3);
  expect(fingers('2', 'x', 'x', '4', '5', '7')).toBe(4);
  expect(fingers('1', 'x', 'x', 'x', 'x', '24')).toBe(2);
});
