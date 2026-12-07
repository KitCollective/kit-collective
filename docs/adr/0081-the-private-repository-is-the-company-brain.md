# The private repository is the company brain; Notion stops being the planning source

Product thinking lives in `kit-collective-private` under `product/`: signals, ideas, briefs, specs, research, decisions, and business plans, organised by the Product specialist. Tickets are GitHub Issues and a Project in the same repository. The public repository keeps the product: code, the glossary, technical decision records and design rules. Notion's Signals, Features, roadmap and decisions are moved into `product/` once and are then no longer the planning source.

## Considered options

- **Keep Notion as Nicklas's planning surface (the old rule in `AGENTS.md`).** Rejected: agents could not act on it, so planning knowledge was split between a tool agents cannot use and files they can.
- **Plan in the public repository.** Rejected: business, legal and product reasoning would be public.

## Consequences

- `AGENTS.md` no longer places Notion outside the authority order. Agents read a Notion page only when Nicklas points at it.
- A Signal lives in `product/signals/`.
- Product writes in the private repository; the Engineer reads the spec and ticket from there.
