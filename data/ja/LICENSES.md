# Vendored JA data

The files in this directory are subsets of two upstream datasets. They are
committed, not downloaded at build time, because Japan Post's download is
blocked from some networks. `pnpm data:ja:curate` re-cuts them from the full
upstream files; every `wxt build` converts them to
`src/generate/ja/data/*.json` (`scripts/ja-data/convert.ts`), and the node
suite fails if that JSON is stale. `sources.json` records the exact revisions.

## `gimei-names.subset.yml` — gimei

Subset of `lib/data/names.yml` from [willnet/gimei](https://github.com/willnet/gimei):
every family name and 800 given names per sex, rows unchanged. Rows whose
hiragana is not the katakana's shift are dropped.

```
Copyright (c) 2012 willnet

MIT License

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## `utf_ken_all.subset.csv` — Japan Post postal codes

40 rows per prefecture of Japan Post's
[`utf_ken_all.csv`](https://www.post.japanpost.jp/zipcode/dl/utf-zip.html)
(UTF-8, one record per line), rows unchanged. Placeholder and qualified town
rows (`以下に掲載がない場合`, `…一円`, `…の次に番地がくる場合`, bracketed
text, 地割/番地/丁目 ranges) and towns that span several postal codes are
filtered out before sampling.

Licence, from Japan Post's
[readme](https://www.post.japanpost.jp/zipcode/dl/utf-readme.html):
「郵便番号データに限っては日本郵便株式会社は著作権を主張しません。自由に配布していただいて結構です。」
(Japan Post claims no copyright in the postal-code data; it may be
redistributed freely.)
