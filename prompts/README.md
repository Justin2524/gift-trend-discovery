# Fixed prompts (v1)

Run `npm run manual:prompts` for the canonical prompt text and stable IDs, defined
in `src/manual/manual-ai-prompts.ts`. Chinese prompts are intended for voluntary
manual use with an assistant of your choice. Availability of any platform feature
is not guaranteed by this toolkit.

| ID | Purpose |
| --- | --- |
| general.v1 | Mainland China young-adult gift categories |
| male-recipient.v1 | Gifts for a boyfriend |
| female-recipient.v1 | Gifts for a girlfriend |
| low-budget.v1 | CNY 100–300 |
| mid-budget.v1 | CNY 300–800 |
| higher-budget.v1 | CNY 800–1500 |
| emerging-gifts.v1 | Newly giftable categories |
| interest-economy.v1 | Interest-led consumption categories |

Copy a prompt yourself. Read the answer, assess whether it contains a useful
category-level signal, then enter a short summary using `manual:add`. Multiple
prompts from one platform remain one family. Never paste an entire answer into a
persistent field. The CLI does not access any assistant or automate a platform.
