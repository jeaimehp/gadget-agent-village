#!/usr/bin/env python3
"""Draws the two homelab diagrams used by the website's guide and the README."""
import os
from html import escape
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'images')
INK, BLUE, SAND, GRASS, PAPER, GREY = '#2b2f45', '#5078b8', '#f7ecc9', '#dff3da', '#f8f8f8', '#6b7088'
def text(x, y, lines, size=15, bold=False, color=INK, anchor='middle'):
    lines = [lines] if isinstance(lines, str) else lines
    return ''.join('<text x="%d" y="%d" font-size="%d" text-anchor="%s" fill="%s"%s>%s</text>' % (x, y + i * (size + 5), size, anchor, color, ' font-weight="700"' if bold else '', escape(l)) for i, l in enumerate(lines))
def rect(x, y, w, h, fill, stroke=INK, width=2, dash=''):
    return '<rect x="%d" y="%d" width="%d" height="%d" rx="12" fill="%s" stroke="%s" stroke-width="%d"%s/>' % (x, y, w, h, fill, stroke, width, ' stroke-dasharray="8 7"' if dash else '')
def box(x, y, w, h, title, lines): return rect(x, y, w, h, '#fff', BLUE, 3) + text(x + w // 2, y + 26, title, 16, True) + text(x + w // 2, y + 49, lines, 14)
def arrow(x1, y1, x2, y2, dash=False): return '<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3" marker-end="url(#a)"%s/>' % (x1, y1, x2, y2, INK, ' stroke-dasharray="7 6"' if dash else '')
def save(name, w, h, title, body):
    open(os.path.join(OUT, name), 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" role="img" font-family="-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif"><title>%s</title><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="%s"/></marker></defs><rect width="100%%" height="100%%" fill="%s"/>%s</svg>\n' % (w, h, w, h, escape(title), INK, PAPER, body))

def overview():
    b = rect(16, 126, 928, 470, 'none', GREY, 2, 'dash') + text(36, 580, 'My home network', 15, True, GREY, 'start')
    b += rect(36, 146, 264, 408, GRASS) + text(168, 172, 'The Mac', 18, True)
    b += box(56, 188, 224, 66, 'AI agents', 'do the work') + arrow(168, 256, 168, 280)
    b += box(56, 282, 224, 66, 'Messenger', 'reports each step') + arrow(168, 350, 168, 374)
    b += box(56, 376, 224, 86, "The Mac's list keeper", ['works out who is doing what,', 'and locks the private parts']) + arrow(168, 464, 168, 484)
    b += box(56, 486, 224, 54, 'Web app', []) + text(168, 531, 'only opens on this Mac', 13)
    b += rect(400, 236, 208, 278, SAND) + text(504, 262, 'The homelab', 18, True)
    b += box(414, 280, 180, 170, 'Always-on list keeper', ['keeps the latest copy', 'of the list, and passes', "locked boxes along. It", "can't open them."]) + text(504, 478, ['stays on when', 'the Mac sleeps'], 14)
    b += rect(708, 236, 216, 278, GRASS) + text(816, 262, 'The old phone', 18, True)
    b += box(722, 280, 188, 170, 'Village app', ['draws the village,', 'unlocks the boxes,', 'and sends back', 'my OK or No']) + text(816, 478, ['on a desk,', 'over Wi-Fi'], 14)
    b += arrow(302, 400, 398, 400) + text(350, 368, ['signed', 'updates'], 13) + arrow(398, 440, 302, 440) + text(350, 460, ['my taps,', "cloud agents'", 'status'], 13)
    b += arrow(706, 340, 610, 340) + text(658, 292, ['"What\'s new?"', 'every second'], 13) + arrow(610, 400, 706, 400) + text(658, 420, ['list and', 'locked boxes'], 13)
    b += rect(384, 16, 240, 72, '#fff', GREY, 2, 'dash') + text(504, 44, 'Cloud agent (optional)', 16, True) + text(504, 68, 'runs on a company\'s computers', 13)
    b += arrow(504, 90, 504, 234, True) + text(516, 156, ['only its own status,', 'by a private route'], 13, anchor='start')
    save('homelab-overview.svg', 960, 612, 'How the homelab version fits together', b)

def permission():
    X = (140, 480, 820); b = ''
    for x, name, sub, fill in zip(X, ('The Mac', 'The homelab', 'The old phone'), ('has the key', 'has no key', 'has the key'), (GRASS, SAND, GRASS)):
        b += '<line x1="%d" y1="84" x2="%d" y2="560" stroke="%s" stroke-width="2" stroke-dasharray="4 6"/>' % (x, x, GREY) + rect(x - 105, 16, 210, 66, fill) + text(x, 44, name, 18, True) + text(x, 67, sub, 14)
    def note(i, y, lines): return rect(X[i] - 118, y, 236, 30 + 20 * len(lines), '#fff', BLUE, 3) + text(X[i], y + 28, lines, 15)
    def go(a, c, y, label): d = 1 if c > a else -1; return arrow(X[a] + 6 * d, y, X[c] - 6 * d, y) + text((X[a] + X[c]) // 2, y - 12, label, 14)
    b += note(0, 102, ['1. Claude asks permission.', 'The Mac locks the request.']) + go(0, 1, 214, '2. Sends the locked box') + go(1, 2, 254, '3. Passes it along, still locked')
    b += note(2, 278, ['4. Unlocks it and shows it.', 'I tap OK or No.']) + go(2, 1, 394, "5. My answer, sealed so it can't be faked") + go(1, 0, 434, '6. Passes the answer along')
    b += note(0, 458, ['7. The Mac checks the seal.', 'Claude goes ahead, or stops.'])
    save('homelab-permission.svg', 960, 576, 'A permission request in the homelab version', b)
overview(); permission()
