import JSZip from 'jszip';
import { SaxesParser } from 'saxes';

const DEFAULT_NAMESPACES = new Set([
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  'http://purl.oclc.org/ooxml/spreadsheetml/main',
  'http://schemas.openxmlformats.org/package/2006/relationships',
  'http://schemas.openxmlformats.org/package/2006/content-types',
]);
const RELATIONSHIP_NAMESPACES = new Set([
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  'http://purl.oclc.org/ooxml/officeDocument/relationships',
]);

const escapeText = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
const escapeAttribute = (value: string) => escapeText(value).replace(/"/g, '&quot;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');

/** Canonicalizes namespace aliases, preserving cell text, formulas and attribute values. */
export function normalizeSpreadsheetXml(xml: string): string {
  const knownNamespaces = [...DEFAULT_NAMESPACES, ...RELATIONSHIP_NAMESPACES];
  if (!knownNamespaces.some(namespace => xml.includes(namespace))) return xml;
  const parser = new SaxesParser({ xmlns: true });
  const output: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
  const stack: { name: string; defaultNamespace: string }[] = [];
  let changed = false;

  parser.on('opentag', tag => {
    const name = DEFAULT_NAMESPACES.has(tag.uri) ? tag.local : tag.name;
    if (name !== tag.name) changed = true;
    const attributes = new Map<string, string>();
    for (const attribute of Object.values(tag.attributes)) {
      const attrName = RELATIONSHIP_NAMESPACES.has(attribute.uri) ? 'r:' + attribute.local : attribute.name;
      if (attrName !== attribute.name) changed = true;
      attributes.set(attrName, attribute.value);
      if (attrName !== attribute.name) attributes.set('xmlns:r', attribute.uri);
    }
    let defaultNamespace = attributes.get('xmlns') ?? stack[stack.length - 1]?.defaultNamespace ?? '';
    if (!name.includes(':') && tag.uri !== defaultNamespace) {
      attributes.set('xmlns', tag.uri);
      defaultNamespace = tag.uri;
      changed = true;
    }
    output.push('<' + name);
    for (const [key, value] of attributes) output.push(' ' + key + '="' + escapeAttribute(value) + '"');
    output.push('>');
    stack.push({ name, defaultNamespace });
  });
  parser.on('closetag', () => {
    const frame = stack.pop();
    if (frame) output.push('</' + frame.name + '>');
  });
  parser.on('text', value => output.push(escapeText(value)));
  parser.on('cdata', value => output.push(escapeText(value)));
  parser.on('comment', value => output.push('<!--' + value + '-->'));
  parser.on('processinginstruction', value => output.push('<?' + value.target + (value.body ? ' ' + value.body : '') + '?>'));
  parser.on('doctype', () => { throw new Error('Unsupported XML declaration in the workbook.'); });
  parser.on('error', error => { throw error; });
  parser.write(xml).close();
  return changed ? output.join('') : xml;
}

/** Rebuilds an in-memory compatibility copy only when ExcelJS cannot read the original. */
export async function normalizeXlsxNamespaces(bytes: ArrayBuffer): Promise<ArrayBuffer | null> {
  const zip = await JSZip.loadAsync(bytes);
  let changed = false;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir || !/\.(xml|rels)$/i.test(entry.name)) continue;
    const xml = await entry.async('string');
    const normalized = normalizeSpreadsheetXml(xml);
    if (normalized !== xml) {
      zip.file(entry.name, normalized);
      changed = true;
    }
  }
  return changed ? zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }) : null;
}
