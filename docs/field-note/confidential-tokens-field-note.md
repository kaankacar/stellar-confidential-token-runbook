# Field Note No. 04: Confidential Tokens on Stellar

*register / transfer / audit. 2026.*

![Field Note No. 04 card](card/card.png)

## Attribution

- **Built by:** Kaan Kacar, Developer Relations at the Stellar Development Foundation, GitHub [kaankacar](https://github.com/kaankacar). The game in this note is Bri Wylde's, GitHub [briwylde08](https://github.com/briwylde08), also Developer Relations at the Foundation. Her unpublished write-up of how the game works is the source for sections 1, 2a and 3 and for three rows of the friction log. The runbook, the runs and the rest are mine.
- **Release:** Confidential Tokens on Stellar by OpenZeppelin. Developer Preview on 29 June 2026 ([the blog post](https://stellar.org/blog/developers/developer-preview-confidential-tokens-on-stellar), [the stream](https://www.youtube.com/watch?v=FxOz4jo3QIE)) and the stable release in `stellar-contracts` [v0.8.0](https://github.com/OpenZeppelin/stellar-contracts/releases/tag/v0.8.0) on 20 October 2026 as the crate [`stellar-confidential` 0.8.0](https://crates.io/crates/stellar-confidential/0.8.0), with [OpenZeppelin's docs page](https://docs.openzeppelin.com/stellar-contracts/tokens/confidential/confidential), [the audit report](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/audits/Stellar%20Contracts%20Library%20v0.8.0%20Audit.pdf) and [the privacy page](https://developers.stellar.org/docs/build/apps/privacy) in the Stellar docs.
- **Demo:** the game, [Who Ate Gerald?](https://gerald.stellar.buzz) (Freighter on testnet), source at [github.com/briwylde08/who-ate-gerald](https://github.com/briwylde08/who-ate-gerald). The runbook walkthrough video `DR-6_confidential-tokens-field-note_2026-11-23.mp4` and the screenshots `DR-6_confidential-tokens-field-note_00` to `09` in the Drive folder [`Demos + Field Notes/Confidential Tokens`](https://drive.google.com/drive/folders/1MJVqev8MqAAEtoPkLrEvElxQAScXhak8). Runbook code: [github.com/kaankacar/stellar-confidential-token-runbook](https://github.com/kaankacar/stellar-confidential-token-runbook), MIT.
- **Repos used:** OpenZeppelin's [`packages/confidential`](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/packages/confidential) at v0.8.0 (`soroban-sdk` 28.0.0). The client SDK [`stellar-confidential-token-sdk`](https://github.com/brozorec/stellar-confidential-token-sdk) 0.3.0 at commit `aad1706` (`@aztec/bb.js` 0.87.0, `@noir-lang/noir_js` 1.0.0-beta.11, circuits and verification keys bundled). The [demo repo](https://github.com/brozorec/stellar-confidential-token-demo) at `626d00f` for its public testnet deployment and its deploy script. Nethermind's [`ultrahonk-soroban-verifier`](https://github.com/NethermindEth/rs-soroban-ultrahonk) 0.1.0 on chain. Stellar CLI 30.0.1 for the contract build, `@stellar/stellar-sdk` 14.6.1, Node 24. The game runs on the July 2026 preview deployment with the SDK vendored at `b3da4fe`; the runbook runs on 0.8.0. Not affiliated with OpenZeppelin.

## 1. What I built

There are two things in this note. The game is Bri's. Who Ate Gerald? is an eight-player social deduction game where confidential token transfers are the clues. Players make private purchases, look into each other's spending, accuse their neighbors, and try to find the werebear before it eats the whole village.

Players log in with Freighter, pick a character, and get secretly assigned as a villager or a werebear. During the day everyone shops at four stores. Some items protect you, some expose other players, some just create chaos. You can even buy Gerald's fingers (Gerald was the first villager the werebear ate, which is how everyone knows there's one around).

Every purchase is a real testnet XLM transfer through a confidential token contract. The chain shows that a player paid a particular shop, but not how much or for what, and since every price in the game is unique, the amount is the item. Once shopping ends, each player can ask Maude McLedger, the contract's auditor, one question about another player's purchases. Then the accusations start. Every night the village banishes one player and the werebear eats one.

Under the hood the game goes through every step of the confidential token lifecycle: registration, deposits, merges, transfers, withdrawals and auditor access. Bri built it in July 2026 on the developer preview, and she wrote it up because she wanted to check what her AI assistant said it had built. The only way to know was to understand the flow herself, and that write-up is the source for this note.

The runbook is mine. OpenZeppelin shipped the stable release on 20 October, and the brief for this note was one sentence: reframe Bri's draft into a Field Note and attach the demo. I added one thing on top. I ran the six steps myself on the stable release, on testnet, with a script that logs every transaction, every proof and every fee. I did it twice, once against the public 0.8.0 deployment the demo repo uses and once against a deployment I made from the same code. Everything here is testnet; there's no confidential token on mainnet yet. The runs took one evening on 23 November and the write-up took a day.

## 2. How it went

### 2a. The game in the wild

The game has been live since the summer, and in that time the Blacksmith alone received 320 confidential payments. Three things from those months are useful to anyone building on this.

**The empty explorer page.** Before Bri automated the merges, the Blacksmith's explorer page showed three transactions despite hundreds of incoming payments. She first thought something had broken, but nothing had. In a confidential transfer the sender submits and authorizes the transaction and the recipient doesn't sign anything. An account page only lists transactions where that account is the source or a signer, so a recipient that's only named as a contract-call argument never shows up. Activity appears when the recipient merges or withdraws, and not before.

**The unmerged pile.** The shops are automated service accounts. They sat for a month collecting tokens because nothing made them merge, and by the time Bri fixed it they had 19,500 XLM they couldn't spend. Nothing was lost, but the shops' public pages stayed empty and hid everything they had received. Now the game server signs a merge for every shop each morning, which needs no proof.

**Where the proofs run.** Generating a proof is heavy. It works in a browser or in a Node.js script, and it's a non-starter in a 128 MB serverless worker. That decided where the game logic lives: players generate the proofs for their own transfers in the browser, and withdrawals, which need proofs too, stay outside the main game loop in a script Bri runs by hand.

### 2b. The six steps on v0.8.0

Four runs on 23 November, all on testnet with friendbot accounts. The logs with timestamps and transaction links are in `docs/field-note/runs/`. Only the numbers that carry a finding are here.

**Run 0, recon.** `pnpm recon`. The public 0.8.0 token and Bri's preview token expose the same eleven functions; the difference is the Soroban SDK underneath, 28.0.0 against 26.1.0. The verifier registry holds one verification key per circuit, and the SDK bundles the same six keys with a manifest of SHA-256 hashes, but nothing in the SDK checks the two against each other before it proves (the README lists that as a known gap). So recon does the check by hand: six of six matched. Then the retention window. The testnet RPC serves about 7.7 days of events, and the public deployment is a month old, 393,630 ledgers outside that window. That comes back in run 2. (Screen 01.)

**Run 1, my own deployment.** The demo repo builds the contracts with `stellar contract build` and deploys verifier, auditor registry, token and factory with one script. It needs Stellar CLI 28.1.0 or newer. Mine was 26.0.0, so I ran the 30.0.1 release binary from a folder without replacing it. Seven wasms in 1 min 12 s, the deployment in 1 min 35 s. The script hardcodes the deployer identity name `admin`; I patched it to read an environment variable. (Screen 07.)

**Run 2, the lifecycle.** `pnpm lifecycle`. Two fresh accounts, Alice and Bob. The demo's end-to-end script derives the confidential keys from a random scalar, which nobody can recover, and registration is single-use per account, so if you lose that key the account can't register again. The SDK ships the recoverable path, a SEP-53 signature by the account's own key over a fixed message, so I used that and derived twice to check it's deterministic. Then: register Alice, register Bob, deposit 100 XLM, merge, transfer 42.5 XLM to Bob, Bob merges, Bob withdraws 10 XLM. Seven transactions in 53.5 s. Every proof took under 0.8 s in Node and is 14,592 bytes. Bob's receiving balance came out as 42.5 XLM by decrypting the transfer event with his viewing key; the chain itself only holds a commitment. (Screens 02 and 04.)

The one surprise was the first fee. Alice's registration cost 2.77 XLM and Bob's, one ledger later, cost 0.015 XLM. The transaction meta explains it: Alice's call restored eight archived ledger entries. The verification keys, the auditor key and the token instance had passed their TTL a month after deployment, and Protocol 23 restores archived entries inside the call that touches them, so the SDK did nothing special and the fee just showed up in the simulation. On my own fresh deployment the same registration cost 0.021 XLM. So if you're the first to touch an old testnet deployment, expect that fee, or extend the TTLs first. (Screen 03.)

The second finding is the one recon predicted. The demo's script starts every state engine at the deployment ledger. On the month-old deployment the RPC refuses that with "startLedger must be within the ledger range", and the SDK rethrows the raw JSON-RPC object, which prints as `[object Object]`. My script starts each engine at the ledger the account registered in. The game's vendored SDK carries a local patch for the same problem.

**Run 3, the auditor and the explorer.** `pnpm auditor`. The transfer event has twelve fields: `from`, `to`, an ephemeral point and nine field elements. There's no `amount`. With the demo auditor's secret, which the demo publishes on purpose, `auditTransfer` returned 42.5 XLM and Alice's balance after the transfer, 57.5 XLM, in 11 ms, with both auditor channels agreeing. A random key returned noise. `auditWithdraw` returned Bob's balance after the withdraw, 32.5 XLM. Then Horizon: Bob's account lists four transactions, and the one that paid him 42.5 XLM isn't among them. That's Bri's empty explorer page, reproduced on the stable release. (Screens 05 and 06.)

Then I repeated runs 0, 2 and 3 on my own deployment. Same results, 0.107 XLM in fees for all seven transactions, no restored entries.

## 3. The mental model that helped me understand

This is the model from Bri's draft, in my words. It's the one I use now. There are three places value lives.

Your regular balance is real XLM in your Stellar account, the amount you see in Freighter. It's public.

The contract pool: the confidential token contract wraps regular XLM and holds everything deposited in one shared pool. The pool's total is public, but who owns what inside it isn't. You can wrap any SEP-41 asset; the game uses XLM.

Your confidential claims: the contract keeps an internal ledger entry for every registered participant. Your entry holds your public keys, your auditor configuration, a pending balance and a spendable balance. The balance fields don't contain readable numbers. Each one is a Pedersen commitment, a balance combined with a large random secret and represented as a point on an elliptic curve. Anyone can read the commitment bytes on chain, but the bytes don't reveal the balance. Only someone with the opening (the original amount and its random secret) can interpret it, so your device has to keep track of what it needs to open and update your commitments.

Pending works as an inbox and spendable as a pocket. Deposits and incoming transfers land in pending. Other participants can add to it by paying you, but they can't spend from it, and neither can you. You first merge the whole pending balance into spendable, all or nothing. Transfers and withdrawals come out of spendable, and only actions you authorize can change it.

Why the split? A zero-knowledge proof is only valid against the exact commitment that existed when you built it. If incoming transfers went straight into spendable, you could start building a payment proof, receive a tiny payment from someone before you submit, and your balance commitment would have changed and your proof would be invalid. Someone could do that on purpose to keep you from ever spending. So pending absorbs the changes from the outside world, and spendable only changes when you act.

A first confidential payment touches all six steps:

1. Register, once per participant per wrapper contract, with a small proof. It binds your keys and your auditor and creates both commitments at zero.
2. Deposit public XLM into the pool. The amount is visible to everyone. Think of it as an exchange: the XLM stays XLM, and what becomes confidential is the claim on it.
3. Merge pending into spendable.
4. Transfer, with a proof that you had enough, that your balance went down by the amount and the receiver's pending went up by the same amount, and that nothing was created or destroyed. The amount stays hidden; the parties and the time don't.
5. Merge again on the receiver's side, whenever they choose.
6. Withdraw part of the claim back to regular XLM. The amount is public again.

The auditor is an encryption keypair, not a Stellar account. Its public key sits in an on-chain registry, and when an account registers it picks which entry audits it, permanently. Every transfer the account sends or receives has to include its amount encrypted to that auditor's key, and the circuit rejects a transfer without valid auditor copies. Whoever holds the matching secret can open every amount for the accounts bound to it. Gerald's registry has one entry, so Maude McLedger audits every villager and every shop.

One note on naming: the code and the docs call the inbox the `receiving` balance. The game, Bri's draft and this section say pending. It's the same balance, and row O7 of the friction log asks for one name.

## 4. Friction log

The log is [friction-log.md](https://github.com/kaankacar/stellar-confidential-token-runbook/blob/main/docs/field-note/friction-log.md): 10 rows, only the problems that change a developer's experience and that OpenZeppelin can act on. The long list, my own mistakes included, is [friction-log-full.md](https://github.com/kaankacar/stellar-confidential-token-runbook/blob/main/docs/field-note/friction-log-full.md).

**Three gotchas from the game.** Registration locks a confidential key hierarchy to one account, and the application has to recreate those exact keys every time the user comes back. Gerald derives them from a deterministic wallet signature over a fixed message. Bri hit a wall with passkeys: WebAuthn assertions use random challenges, so they aren't stable for key derivation, and support for the PRF extension is spotty. On top of that, a passkey wallet on Stellar is usually a new contract account, so moving a user to one makes them a new participant, and the old balance doesn't follow without a public withdrawal and deposit. (O9.) The other two are above: the proof memory that rules out small workers (O8), and service accounts that never merge by themselves (full log, by design).

**What I would ask OpenZeppelin to fix, in order:**

1. Publish the SDK, or reserve the name. Today it is a git dependency from a personal repo, and `npm install stellar-confidential-token-sdk` installs an unrelated project. (O1.)
2. Make the end-to-end example derive keys the recoverable way. It ships the SEP-53 derivation and then uses a random scalar. (O2.)
3. Clamp `fetchEvents` to the RPC window and wrap RPC errors in an `Error`. The example's `fromLedger: deployedAtLedger` stops working a week after deployment. (O3.)
4. Check the on-chain verification keys against the bundle before the first proof. It is a declared gap and a one-call fix. (O4.)
5. Say somewhere that a dormant deployment costs XLM to wake, and that a vanilla token has no admin to extend TTLs. (O5.)
6. One name for the inbox balance across the blog, the docs and the code. (O7.)
7. Update the docs page and the demo README: the demo is on 0.8.0 now, and the verifier and circuits are in the audit. (O6, O10.)

## 5. Where I think this goes

Games aren't what this was built for, and Bri says so in her draft. But the patterns in Gerald (a public pool with private claims, an inbox that absorbs the outside world, an auditor who can open every amount) map directly onto payroll, supplier payments or treasury moves.

I think the stable release is where this starts for real. Issuers get the compliance extension in the same crate: freezing, an authorization policy, clawback. OpenZeppelin has a designated-auditor and approval-gate profile for real-world assets open as [PR #976](https://github.com/OpenZeppelin/stellar-contracts/pull/976), and Boyan Barakov's [issuer-controlled confidential stablecoin](https://stellar.org/blog/developers/practical-confidential-stablecoins-an-issuer-controlled-architecture) post is the design to read first. Two things to watch before mainnet. The verifier only accepts the non-zero-knowledge UltraHonk flavour today, so OpenZeppelin doesn't yet guarantee that the proofs themselves keep amounts private, and Nethermind's zero-knowledge verifier is [PR #38](https://github.com/NethermindEth/rs-soroban-ultrahonk/pull/38), still open. And the wallet side: a client has to keep openings it can only read from a seven-day event window, or run an indexer. I'd watch for the first wallet that does both well.

## 6. Try it yourself

Play the game at [gerald.stellar.buzz](https://gerald.stellar.buzz) with Freighter set to testnet, and read [its source](https://github.com/briwylde08/who-ate-gerald). Bri published it as a reference example rather than a template.

Run the six steps on the stable release:

```bash
git clone https://github.com/kaankacar/stellar-confidential-token-runbook && cd stellar-confidential-token-runbook
pnpm install                    # Node 22+, pnpm 10 or 11; the SDK compiles on install
cp .env.example .env            # leave the keys empty: friendbot creates throwaway ones
pnpm recon -- --log runs/run0.log       # read-only: keys, window, interfaces
pnpm lifecycle -- --log runs/run2.log   # seven transactions on the public 0.8.0 deployment
pnpm auditor -- --log runs/run3.log     # decrypt the transfer, check Bob's empty page
```

Set `AUDITOR_SECRET_HEX` in `.env` to the demo auditor's secret from `packages/app/lib/deployment.ts` of the [demo repo](https://github.com/brozorec/stellar-confidential-token-demo) before `pnpm auditor`. To deploy your own token, follow the demo repo's `pnpm build:contracts` and `pnpm deploy:contracts` with Stellar CLI 28.1.0 or newer, then put the four contract ids in `config/deployment.own.json` and add `--deployment own`.

Read [OpenZeppelin's docs](https://docs.openzeppelin.com/stellar-contracts/tokens/confidential/confidential), the [protocol docs in the repo](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/packages/confidential/docs) and the [privacy page](https://developers.stellar.org/docs/build/apps/privacy). Bring questions to the next Stellar Developers Meeting.
