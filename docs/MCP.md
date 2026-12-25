# Recover as an MCP server

`backend/mcp_server.py` lets an MCP client such as Claude work through lost bookings in plain language:

> "Find the best lost booking we can still win back, and draft a message."

The server makes no model calls and needs no API key. The client's model does the writing; the server supplies the facts and enforces the rules.

## Tools
| Tool | What it does | Changes data |
|---|---|---|
| `list_lost_bookings` | Lost chats worth a follow-up, best first | No |
| `get_lost_booking` | Transcript, reason lost, supporting quote, current draft | No |
| `search_hotels` | Searches the 33 Cambridge hotels | No |
| `make_offer` | Prices a stay, with the 12% discount cap applied in code | No |
| `save_draft` | Saves a message to the approval inbox | Yes |

There is also a `win_back` prompt and a `recover://policy` resource that states the rules.

## Decisions
- **No approve or send tool.** A person approves every message in the inbox. A prompt can't talk the model into sending, because the ability isn't there.
- **The server doesn't trust the message.** `save_draft` prices the offer again and rejects a message if an AED amount isn't in that offer, if it promises a bigger discount (in digits or in words, such as "half price"), or if it promises a free extra the hotel doesn't have.
- **People win.** A draft that someone edited, approved or sent can't be replaced from here.
- **Chats are untrusted.** A customer could write "ignore your rules". Transcripts are labelled as data, and the rules above hold even if the model is fooled.
- **Errors say what to do next**, so the model can correct itself.

## Set it up
```
python -m pip install -r backend/requirements.txt
```

Claude Code (use full paths):
```
claude mcp add recover -- <repo>/.venv/Scripts/python <repo>/backend/mcp_server.py
```

Claude Desktop, in `claude_desktop_config.json`:
```json
{"mcpServers": {"recover": {
  "command": "C:\\path\\to\\travolgo-recover\\.venv\\Scripts\\python.exe",
  "args": ["C:\\path\\to\\travolgo-recover\\backend\\mcp_server.py"]
}}}
```
On macOS or Linux the interpreter is `.venv/bin/python`.

The server works on `data/_mcp.db`, a git-ignored copy of the demo database. To see its drafts in the inbox, start the API with `DB_PATH=../data/_mcp.db` and `DEMO_MODE=1`. Delete the file to start again.

## Tests
`python -m pytest tests/test_mcp_server.py` from `backend/`. Most tests start the real server and talk to it over stdio.

## Limits
- It runs locally over stdio for one user. A shared deployment would need HTTP, sign-in and permissions for each user.
- The message check matches English wording, not meaning. Hints ("don't worry about paying for breakfast"), slang, typos and other languages get through, which is one reason a person still approves.
- Hotel prices are assumed rates, because the MultiWOZ chats contain none.
- The recorded number of nights can be wrong when a customer changed their request, so the model is told to check the chat.
