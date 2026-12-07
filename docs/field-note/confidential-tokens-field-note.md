# Field Note 001 Confidential Tokens on Stellar

![Field Note card](card/card.png)

Author: Kaan Kacar

*In this Field Note I wrote down what I ran into while testing OpenZeppelin's confidential token 0.8.0 stable release on Stellar network.*

Confidential tokens came to Stellar in two steps: a [developer preview](https://stellar.org/blog/developers/developer-preview-confidential-tokens-on-stellar) with a testnet [demo](https://stellar-confidential-token-demo.billowing-moon-0c6f.workers.dev/) in June 2026, and the stable release in stellar-contracts [0.8.0](https://github.com/OpenZeppelin/stellar-contracts/releases/tag/v0.8.0) in October with the ability to deploy to mainnet. Later this year the SDK will be released.

The idea is a wrapper around any Stellar token where your balance is stored as a commitment instead of a number, every transfer carries a zero-knowledge proof (instead of a visible amount like you're used to), and an auditor key can open the amounts when it has to. Who paid whom stays public but the amount is hidden. When I talk to developers and teams, I always use the analogy of payroll on blockchain where you can see that your coworkers have gotten paid without knowing what their wages are.

I ran one confidential payment on OpenZeppelin's 0.8.0 release on Testnet and opened the hidden amount with the auditor's key. Three things got in the way, and I go through each below:

- The client SDK is a GitHub-only demo. The production one is still in audit.
- A month-old Testnet deployment charges the first caller to wake it up.
- A payment never shows up on the recipient's explorer page, because they don't sign it.

If you want to repeat it, [my runbook](https://github.com/kaankacar/stellar-confidential-token-runbook) runs it end to end with three scripts. For a live example, OpenZeppelin's [demo](https://stellar-confidential-token-demo.billowing-moon-0c6f.workers.dev/) runs the same flow on the 0.8.0 deployment I used.

## 1. What I built

The runbook is a small TypeScript repo that makes one confidential payment between two fresh Testnet accounts, Alice and Bob. It runs the whole flow, from register to withdraw, and logs every transaction, proof and fee. I ran it on Testnet, against the public 0.8.0 deployment that Boyan Barakov's (Senior OSS Developer, OpenZeppelin) [demo repo](https://github.com/brozorec/stellar-confidential-token-demo) uses and against my own deployment, built with that repo's scripts plus a one-line patch for the deployer name. The client SDK is in testnet and not meant for production.

## 2. How it went

I did four runs and the logs with transaction links are [in the repo](https://github.com/kaankacar/stellar-confidential-token-runbook/tree/main/docs/field-note/runs). What I learned:

1. Before the first proof I did two checks the SDK doesn't do for you. The verification keys registered onchain and the ones bundled in the SDK should be the same, and they were, but nothing checks that automatically, so I compared them myself.
2. The second was regarding Stellar RPC. The public Testnet RPC keeps about a week of events, and the public deployment was a month old, so the demo's way of syncing from the deployment ledger didn't work anymore. My script syncs from the ledger the account registered in instead.

**The first fee surprised me.** Alice's registration cost 2.77 XLM, and Bob's (one ledger later) 0.015 XLM. The difference was that Alice's call also restored eight archived ledger entries that had expired since the deployment went up a month earlier. On my own fresh deployment the same registration cost 0.021 XLM. So if you're the first one to touch an old deployment, that first call pays for waking it up.

![The first registration restored eight archived entries and cost 2.77 XLM](shots/DR-6_confidential-tokens-field-note_03-restore-fee.png)

**Then I played the auditor.** The transfer event onchain has 12 fields and none of them is an amount. With the demo auditor's secret (the demo repo publishes it on purpose) auditTransfer gave me back the 42.5 XLM I had sent and Alice's balance after it. The last thing I checked was Bob's account page: it had four transactions, and the one that paid him isn't one of them, because he never signed anything.

![Bob's account page on Stellar Expert: four transactions, but the one that paid him isn't there](shots/DR-6_confidential-tokens-field-note_05-bob-account-empty.png)

## 3. The mental model that helped me understand

Value lives in three places:

- Your regular XLM balance which is public
- The contract's pool whose total is public but not who owns what
- Your confidential claims, a pending balance and a spendable balance stored as commitments only you can open.

Your confidential balance has two parts. Money sent to you lands in a pending balance, like an inbox, and you can't spend it until you merge it, all at once, into your spendable balance. The split is there because a proof is only valid against the exact commitment it was built for, so an incoming payment can't invalidate the transfer you're about to submit.

**A first confidential payment touches all six steps:**

1. Register each account once, sender and recipient alike. It binds your keys and your auditor.
2. Deposit public XLM into the pool. The amount is visible.
3. Merge pending into spendable.
4. Transfer with a proof that you had enough.
5. Merge again on the receiver's side, whenever they choose.
6. Withdraw back to regular XLM. The amount is public again.

The auditor is an encryption keypair. You pick yours when you register, permanently, and every transfer carries a copy the auditor can open.

## 4. Friction log

The log is [friction-log.md](https://github.com/kaankacar/stellar-confidential-token-runbook/blob/main/docs/field-note/friction-log.md): 7 rows, only the problems OpenZeppelin can act on.

What I'd fix first: publish the SDK or reserve the name (`npm install stellar-confidential-token-sdk` installs an unrelated project today), make the end-to-end example derive keys the recoverable way since registration is single-use, and use one name for the inbox balance (the blog says pending, the code and the docs say `receiving`).

## 5. Where I think this goes

The patterns here (a public pool with private claims, an inbox that absorbs the outside world, an auditor who can open every amount) map directly onto payroll, supplier payments or treasury moves. Boyan Barakov's [issuer-controlled confidential stablecoin](https://stellar.org/blog/developers/practical-confidential-stablecoins-an-issuer-controlled-architecture) post is the design to read first in my opinion.

## 6. Try it yourself

Run the six steps on the stable release, on Testnet:

```bash
git clone https://github.com/kaankacar/stellar-confidential-token-runbook && cd stellar-confidential-token-runbook
pnpm install                    # Node 22+, pnpm 10 or 11; the SDK compiles on install
cp .env.example .env            # leave the keys empty: friendbot creates throwaway ones
pnpm recon -- --log runs/run0.log       # read-only: keys, window, interfaces
pnpm lifecycle -- --log runs/run2.log   # seven transactions on the public 0.8.0 deployment
pnpm auditor -- --log runs/run3.log     # decrypt the transfer, check Bob's account page
```

The demo auditor's secret for `pnpm auditor` is in the [demo repo](https://github.com/brozorec/stellar-confidential-token-demo), and the README covers deploying your own token. Then read [OpenZeppelin's docs](https://docs.openzeppelin.com/stellar-contracts/tokens/confidential/confidential) and the [privacy page](https://developers.stellar.org/docs/build/apps/privacy). If you build on this, bring it to the next Stellar Developer Meeting; your run can be the next Field Note!

## Attribution

- **Release:** Confidential Tokens on Stellar by OpenZeppelin, [0.8.0](https://github.com/OpenZeppelin/stellar-contracts/releases/tag/v0.8.0) of `stellar-contracts`, 20 October 2026 ([OpenZeppelin's docs](https://docs.openzeppelin.com/stellar-contracts/tokens/confidential/confidential), [the privacy page](https://developers.stellar.org/docs/build/apps/privacy) in the Stellar docs).
- **Demo:** the runbook's logs and screenshots in [its repo](https://github.com/kaankacar/stellar-confidential-token-runbook), and OpenZeppelin's [live demo](https://stellar-confidential-token-demo.billowing-moon-0c6f.workers.dev/).
- **Repos used:** OpenZeppelin's [`packages/confidential`](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/packages/confidential) at v0.8.0, the client SDK [`stellar-confidential-token-sdk`](https://github.com/brozorec/stellar-confidential-token-sdk) at commit `aad1706`, and the [demo repo](https://github.com/brozorec/stellar-confidential-token-demo) for its public Testnet deployment. Runbook: [github.com/kaankacar/stellar-confidential-token-runbook](https://github.com/kaankacar/stellar-confidential-token-runbook)

## Changelog

- **2 December 2026.** First version, on `stellar-confidential` 0.8.0 and the client SDK at commit `aad1706`.
- **4 December 2026.** Rewrote the note shorter, around what I ran, what got in the way and where to start. The friction log now has 7 rows, all from my own runs.
