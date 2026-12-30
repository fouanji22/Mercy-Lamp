"""Builds src/data/daily.json from tools/plan.txt (titles + passages) and tools/meditations/MM.md.

Meditation files hold one block per day:
  ## 01-01
  M: meditation text (blank-line-separated paragraphs allowed until Q:)
  Q: reflection question
  P: closing prayer
Run: python3 tools/build-daily.py
"""
import datetime, json, os, re

here = os.path.dirname(__file__)
plan = [l.strip().split(' | ') for l in open(os.path.join(here, 'plan.txt')) if l.strip() and not l.startswith('#')]
assert len(plan) == 366, len(plan)
days = [datetime.date(2024, 1, 1) + datetime.timedelta(n) for n in range(366)]  # 2024 is a leap year
out = {}
for d, (title, ref) in zip(days, plan):
    out[d.strftime('%m-%d')] = {'title': title, 'ref': ref}

med_dir = os.path.join(here, 'meditations')
written = 0
for fn in sorted(os.listdir(med_dir)):
    if not fn.endswith('.md'):
        continue
    text = open(os.path.join(med_dir, fn), encoding='utf-8').read()
    for block in re.split(r'^## ', text, flags=re.M)[1:]:
        key, body = block.split('\n', 1)
        key = key.strip()
        m = re.search(r'^M:\s*(.*?)\n\s*Q:\s*(.*?)\n\s*P:\s*(.*?)\s*$', body.strip(), flags=re.S | re.M)
        if not m or key not in out:
            raise SystemExit(f'bad block {fn} {key}')
        out[key].update(meditation=m[1].strip(), question=m[2].strip(), prayer=m[3].strip())
        written += 1
json.dump(out, open(os.path.join(here, '..', 'src', 'data', 'daily.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(f'{len(out)} days, {written} meditations written')
