export function macroText(lines: readonly string[], channel: 'p' | 'e') {
  return lines.map(line => line.replace(/^(\s*)\/[pe](?=\s|$)/u, '$1/' + channel)).join('\n')
}
