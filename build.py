#!/usr/bin/env python3
import re, pathlib

root = pathlib.Path('/workspace')
pieces_dir = root / 'pieces'
src = root / 'src'

PIECE_MAP = {
    'pw': 'Chess_plt45.svg', 'nw': 'Chess_nlt45.svg', 'bw': 'Chess_blt45.svg',
    'rw': 'Chess_rlt45.svg', 'qw': 'Chess_qlt45.svg', 'kw': 'Chess_klt45.svg',
    'pb': 'Chess_pdt45.svg', 'nb': 'Chess_ndt45.svg', 'bb': 'Chess_bdt45.svg',
    'rb': 'Chess_rdt45.svg', 'qb': 'Chess_qdt45.svg', 'kb': 'Chess_kdt45.svg',
}

symbols = []
for pid, fname in PIECE_MAP.items():
    raw = (pieces_dir / fname).read_text(encoding='utf-8')
    m = re.search(r'<svg[^>]*>(.*)</svg>', raw, re.S)
    inner = m.group(1)
    inner = inner.replace('xmlns:xlink="http://www.w3.org/1999/xlink"', '')
    symbols.append(f'<symbol id="p-{pid}" viewBox="0 0 45 45">{inner}</symbol>')

defs = ('<svg width="0" height="0" style="position:absolute" aria-hidden="true">'
        '<defs>' + ''.join(symbols) + '</defs></svg>')

template = (src / 'index.template.html').read_text(encoding='utf-8')
chess_js = (src / 'chess.js').read_text(encoding='utf-8')
engine_js = (src / 'engine.js').read_text(encoding='utf-8')
app_js = (src / 'app.js').read_text(encoding='utf-8')

def strip_module(js):
    return js.replace("if (typeof module !== 'undefined') module.exports =", "// if (typeof module !== 'undefined') module.exports =")

out = template
out = out.replace('<script>\n/*__PIECE_SYMBOLS__*/\n</script>', defs)
out = out.replace('/*__CHESS_JS__*/', strip_module(chess_js))
out = out.replace('/*__ENGINE_JS__*/', strip_module(engine_js))
out = out.replace('/*__APP_JS__*/', app_js)

(root / 'index.html').write_text(out, encoding='utf-8')
print('index.html généré :', len(out), 'octets')
