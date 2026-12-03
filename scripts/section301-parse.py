import re, json, sys
t = open(sys.argv[1]).read()
def between(start_pat, end_pat):
    s = re.search(start_pat, t)
    e = re.search(end_pat, t[s.end():])
    return t[s.start(): s.end() + e.start()]
segs = {
  'List 1': ('9903.88.01', r'\(b\) Heading 9903\.88\.01 applies', r'\n\(c\) '),
  'List 2': ('9903.88.02', r'\(d\) Heading 9903\.88\.02 applies', r'\n\(e\) '),
  'List 3': ('9903.88.03', r'\(f\) Heading 9903\.88\.03 applies', r'\n\(g\) '),
  'List 4A': ('9903.88.15', r'\(s\) Heading 9903\.88\.15 applies to:', r'\n\(ii\) |\n\(t\) '),
}
out = {}
for name, (heading, sp, ep) in segs.items():
    seg = between(sp, ep)
    # drop the opening sentence (exclusion headings), keep 8-digit subheadings
    codes = sorted(set(re.findall(r'\d{4}\.\d{2}\.\d{2}', seg.split(']', 1)[-1])) - {heading})
    codes = [c for c in codes if not c.startswith('9903.')]
    out[name] = {'heading': heading, 'codes': codes}
    print(name, heading, len(codes), codes[:3], seg[-120:].replace('\n',' ')[:120])
json.dump(out, open(sys.argv[2], 'w'), indent=1)
