# digital-dashboard

| Criterion | How to check | Origin |
|---|---|---|
| After a fetch, `guidebook-alt.utf8.txt` sits next to the published `guidebook-alt.txt` and holds its text decoded from CP932, in UTF-8 with LF line endings | `bash plugins/digital-dashboard/skills/digital-dashboard/tests/test-digital-dashboard.sh` check `"fetch writes a UTF-8 copy of the guidebook text with LF line endings"` passes | #661 |
| When the published `guidebook-alt.txt` fails its SHA-256 check, no UTF-8 copy is written | `bash plugins/digital-dashboard/skills/digital-dashboard/tests/test-digital-dashboard.sh` check `"fetch writes no UTF-8 copy when the guidebook text fails its fingerprint"` passes | #661 |
| The on-demand row that `attachments.py` prints for the guidebook text names `guidebook-alt.utf8.txt`, not `guidebook-alt.txt` | `bash plugins/digital-dashboard/skills/digital-dashboard/tests/test-digital-dashboard.sh` check `"the on-demand row names the UTF-8 copy of the guidebook text"` passes | #661 |
| Fetch still rejects a file whose fingerprint differs | `bash plugins/digital-dashboard/skills/digital-dashboard/tests/test-digital-dashboard.sh` check `"fetch rejects a file whose fingerprint differs"` passes | #661 |
| A second fetch downloads nothing | `bash plugins/digital-dashboard/skills/digital-dashboard/tests/test-digital-dashboard.sh` check `"a second fetch downloads nothing"` passes | #661 |
| The manifest lists the official files with their fingerprints | `bash plugins/digital-dashboard/skills/digital-dashboard/tests/test-digital-dashboard.sh` check `"the manifest lists official files with fingerprints"` passes | #661 |
