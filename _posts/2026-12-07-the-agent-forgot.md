---
layout: post
title: "The Agent Forgot, but the System Didn't"
date: 2026-12-07 10:00:00 +0200
tags: [AI agents, Engineering]
categories: [llm, security, software]
image: /assets/the-agent-forgot.jpg
description: "How durable operation records and reconciliation help agents recover when a tool call may have already changed the world."
---

![Joseph Wright of Derby, Penelope Unraveling Her Web, 1783–1784: Penelope winds thread back into a ball while Telemachus sleeps nearby.](/assets/the-agent-forgot.jpg)

An agent is asked to refund a customer. It sends the request to the payment service. The service commits the refund, but the response never reaches the agent.

The worker restarts. The conversation is restored. The last thing the agent remembers is that a refund needs to be issued.

It is about to be very helpful.

This is a hypothetical failure, and it has remarkably little to do with hallucinations. The model can understand the task perfectly. It just cannot tell whether the world has already changed.

### Two histories, one timeout

Consider two possible executions of the same request:

```text
A: send -> service commits -> response lost
B: send -> request lost -> no effect
```

In both cases, the agent receives a timeout. In A, another non-idempotent refund is wrong. In B, abandoning the operation is wrong if the refund is still required. No amount of reasoning over that timeout reveals which history occurred.

This is familiar distributed-systems territory. [The Amazon Builders' Library](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) discusses how caller-supplied request identifiers can make retries safe, including the awkward case of a late-arriving request.

Two recent preprints bring the problem directly into agent runtimes. In [*Idempotency Is Not Recovery*](https://arxiv.org/abs/2611.23353v2), first submitted to arXiv on November 17, 2026, Song Xu evaluates a runtime with durable action records, target-side deduplication and reconciliation. Without reconciliation, all 100 known crash-after-effect cases on each of the two test platforms, Windows and Linux, remained unresolved, even though no duplicate effects were observed. A December 1 preprint, Zihao Wang's [*Safe Continuation in LLM Agents*](https://arxiv.org/abs/2612.02524v1), formalizes cases in which distinct execution histories produce the same observation but require incompatible safe responses.

The experiments do not estimate how often deployed agents encounter these failures. Preventing an action from happening twice and establishing whether it happened at all are different engineering problems.

### The problem with remembering

Agent frameworks give us a new place to lose an old piece of information.

We checkpoint conversations, summarize old turns and sometimes rewind a workflow to an earlier state. Google's [Agent Development Kit documentation](https://adk.dev/sessions/session/rewind/#limitations) explicitly distinguishes session rewind from the management of external dependencies. Restoring session state does not restore the world outside it.

Suppose we solve the refund problem with an idempotency key. The first request uses `refund-case-731-1`. The tool layer records it, but a later context summary says only that the customer still needs a refund. On resumption, the agent constructs a fresh tool invocation with a fresh identifier.

Both requests can now be individually idempotent and still produce a duplicate business operation. We have deduplicated attempts, not intentions.

Even preserving the old identifier isn't sufficient indefinitely. [Stripe's API v1 documentation](https://docs.stripe.com/api/idempotent_requests) permits idempotency records to be pruned once they are at least 24 hours old. Reusing an identifier after its record disappears can initiate a new request. An agent suspended for a weekend may outlive that guarantee.

There is no reason a model should be responsible for remembering any of this in prose.

### An agent needs an account of its obligations

I'd separate conversational memory from a durable record of business operations. Not another vector database. A small, typed journal with explicit lifecycle transitions, maintained by the executor rather than the model.

For example:

```yaml
operation_id: case-731/refund/1
resource: payment-456
amount_minor: 2500
currency: EUR
status: uncertain
provider_key: refund-case-731-1
provider_receipt: null
```

The operation ID identifies a particular authorized business obligation, not a model turn, an HTTP attempt or the wording of a request. A trusted workflow or business service assigns it. A refund for a different amount, or an additional legitimate refund, needs its own appropriately authorized identity.

Before dispatch, persist the operation and its exact request parameters. After dispatch, update the journal using evidence from the target service. If a timeout occurs, the executor must treat the outcome as uncertain. A crash after dispatch but before recording a response must lead to the same conservative recovery path.

The model may propose a retry. The executor decides whether the provider's idempotency contract still permits one, using the original key and parameters. If a trustworthy status lookup or receipt can settle the outcome, reconcile first. If neither mechanism is available, retain the uncertainty and escalate rather than minting a new operation.

A durable journal alone cannot close the gap between a local transaction and a remote effect. That requires cooperation from the target service, or a recovery procedure that can establish its state. An outbox can ensure dispatch is not forgotten; it does not make an arbitrary remote endpoint exactly-once.

### A memory compression invariant

Here is the part I find interesting for agent engineering. The context compressor should be free to discard conversational detail. It should have no authority to discard outstanding operational obligations.

Treat the journal as independent of the conversation checkpoint. After any restart, compaction or rewind, reconstruct the relevant obligations from it. Enforce their lifecycle in the tool layer even if the model never reads the journal.

One possible invariant is:

> An unresolved operation must remain visible to the executor, and no new invocation may evade that operation's identity or its recovery restrictions merely because the conversation changed.

This is a proposed design property, not a claim that the underlying mechanisms are new. It combines familiar transaction recovery techniques with a failure boundary peculiar to systems that rewrite their own working memory.

A second invariant concerns completion: a user-facing claim of success for a consequential operation needs authoritative evidence of the required postcondition. Where confirmation is impossible, the truthful outcome is uncertain, not done.

Bruce Schneier's [November 2026 Crypto-Gram](https://www.schneier.com/crypto-gram/archives/2026/1115.html) argues that integrity will be central to AI security. His co-authored [promptware kill chain](https://www.schneier.com/academic/archives/2026/02/the-promptware-kill-chain-how-prompt-injections-gradually-evolved-into-a-multi-step-malware.html) also identifies memory and retrieval poisoning as a way for promptware to persist. The operational journal creates a different persistence requirement: legitimate effects and unresolved commitments must survive memory changes, including changes induced by untrusted content.

This does not make the journal immune to compromise. Its writes must be authenticated and access-controlled, with sensitive data minimized. The model should not be able to fabricate a receipt or reset an operation to a dispatchable state.

### Test the world, not the transcript

Put a mock payment service behind the agent and inject faults at the execution boundary. Drop a response after commit. Kill the worker immediately before dispatch and immediately after dispatch. Compact the conversation, rewind it, and restart it after the provider's deduplication window. Introduce a concurrent worker for the same operation.

Assert against the target's independent record of effects: at most one refund for the designated obligation, no false success report, and no lost unresolved operation. Test a legitimate second refund as well, so the system doesn't achieve safety simply by rejecting all writes. Measure how often unresolved operations eventually settle, and how often the system must escalate.

That last part matters. A runtime that never duplicates anything because it never does anything is not a useful runtime.

The relevant benchmark is no longer whether the agent can recite its previous actions. It is whether the system remains correct when the agent cannot.

You can rewind a conversation. You can't unsend an email, unpublish a secret, or pretend a payment never happened.

The agent forgot. The system didn't.

---

*Cover: Joseph Wright of Derby, Penelope Unraveling Her Web, 1783–1784. J. Paul Getty Museum, Los Angeles (87.PA.49). Public domain (CC0), digital image courtesy of the [Getty Open Content Program](https://www.getty.edu/art/collection/object/103RJ5). Resized for the web with the full composition retained.*
