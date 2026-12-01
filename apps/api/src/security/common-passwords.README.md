# common-passwords.txt

The 10,000 most common passwords that are **12 or more characters** long, lower-cased, in
popularity order. Shorter passwords are already rejected by the 12-character minimum (FR-026),
so they are left out.

Source: SecLists `Passwords/Common-Credentials/xato-net-10-million-passwords-1000000.txt`
(github.com/danielmiessler/SecLists, MIT licence). Regenerate with:

```bash
awk 'length($0) >= 12' xato-net-10-million-passwords-1000000.txt | tr 'A-Z' 'a-z' \
  | awk '!seen[$0]++' | head -10000 > common-passwords.txt
```
