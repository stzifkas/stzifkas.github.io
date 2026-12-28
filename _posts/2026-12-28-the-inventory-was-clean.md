---
layout: post
title: "The Inventory Was Clean"
date: 2026-12-28 15:00:00 +0200
tags: [Cryptography, Security, Python]
categories: [security, crypto, software]
image: /assets/the-inventory-was-clean.jpg
focus: 50% 35%
description: "A cryptographic inventory tells you what your software uses. It does not necessarily tell you what your data still depends on."
---

![Quinten Massys, The Moneylender and his Wife. Two figures inspect a scale and a book surrounded by objects of value.](/assets/the-inventory-was-clean.jpg)

On December 5, [OpenAI](https://openai.com/index/joint-statement-recent-advances-cryptography/) and [Anthropic](https://www.anthropic.com/news/joint-statement-cryptography) published a rather unusual joint statement. While evaluating unreleased models, both companies had independently identified previously unknown mathematical weaknesses in cryptography used on the internet.

They did not publish the affected algorithms, the methods or the discovery timelines. They said the findings did not affect NIST's post-quantum standards and did not pose an immediate threat to the public.

So this is not an article about how the models broke RSA. We don't know that they did. There is a larger engineering problem here, and we don't need the details of the discoveries to examine it.

On December 23, Trail of Bits released [Cryptogrep](https://blog.trailofbits.com/2026/12/23/its-10-p.m.-do-you-know-what-your-crypto-is-doing/), a static analysis tool for discovering cryptographic operations and exporting, among other formats, a CycloneDX Cryptography Bill of Materials (CBOM). At release it supports 26 libraries across nine programming languages. It tries to classify operations, algorithms and key sizes, and separately reports cases where it cannot determine the algorithm.

Excellent. Something we can actually put in CI.

Now imagine that, six months from now, we run it across our repository and there is no vulnerable cryptography left.

The backups are still there.

### Two inventories

There are two questions worth asking about a cryptographic migration:

1. Which cryptographic operations can our software perform today?
2. Which cryptographic operations does the confidentiality or authenticity of the information we already produced still depend on?

The second is not a different formulation of the first.

A repository has a current revision. A database has historical versions. An object store has replicas, versioned objects and backups. A customer may have downloaded a file that cannot be recalled. An observer may have recorded traffic that we no longer have ourselves.

Cryptography creates artifacts with a lifecycle independent of the program that created them.

A [CBOM](https://cyclonedx.org/capabilities/cbom/) can represent more than source-code call sites: algorithms, key material, certificates, protocols and their associations. NIST's [cryptographic discovery and inventory guidance](https://pages.nist.gov/nccoe-migration-post-quantum-cryptography/FAQ/) also explicitly includes sensitive data and data flows. The point isn't that these approaches forgot data. It's that a scan of today's code cannot, on its own, provide evidence about every surviving artifact.

And even a fairly extensive inventory of cryptographic assets does not tell us which historical dependencies have actually been retired.

### The envelope has a memory

Consider a hypothetical archival service using envelope encryption. A randomly generated data encryption key (DEK) encrypts an object. A separate key encryption key (KEK) protects the DEK. The encrypted object and its wrapped key are stored together.

This is the familiar construction described in the [Google Cloud KMS envelope-encryption documentation](https://docs.cloud.google.com/kms/docs/envelope-encryption).

Suppose we migrate the key protection mechanism. The old wrapper is replaced by a new wrapper generated under the new scheme. We leave the encrypted data alone because reprocessing several petabytes would be unpleasant.

The following two states may now exist:

```text
Live object:
    ciphertext C  +  new wrapped DEK

Historical backup:
    ciphertext C  +  old wrapped DEK
```

Both wrappers lead to the same DEK. The new mechanism may be excellent. It does not change the security of an old copy.

There is a slightly stranger case: an old wrapper could survive independently of the object. If a recipient can obtain that wrapper, recover its underlying DEK and obtain the unchanged ciphertext from somewhere else, the new wrapper has not made that ciphertext confidential against that recipient.

The relevant unit is not the storage location. It is the cryptographic relationship between copies.

This is conditional on the old key protection actually failing and the relevant artifacts being accessible. It is not evidence that any particular public-key scheme has already been broken. Nor is rewrapping inherently wrong: it is often exactly the right operation when the old protection remains secure and the old wrappers can be retired.

But the conditions are important.

### A small experiment

We can reproduce the distinction without a quantum computer, a cryptanalytic breakthrough or a punch card. We just simulate the availability of the old KEK.

```python
from os import urandom
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.keywrap import aes_key_wrap, aes_key_unwrap

old_kek, new_kek, dek = (urandom(32) for _ in range(3))
nonce = urandom(12)
plaintext = b"synthetic customer archive"
ciphertext = AESGCM(dek).encrypt(nonce, plaintext, None)
old_wrap = aes_key_wrap(old_kek, dek)
new_wrap = aes_key_wrap(new_kek, dek)
assert aes_key_unwrap(new_kek, new_wrap) == dek

recovered_dek = aes_key_unwrap(old_kek, old_wrap)
print("Old wrapper opens unchanged ciphertext:",
      AESGCM(recovered_dek).decrypt(nonce, ciphertext, None) == plaintext)

fresh_dek, fresh_nonce = urandom(32), urandom(12)
fresh_ciphertext = AESGCM(fresh_dek).encrypt(fresh_nonce, plaintext, None)
fresh_wrap = aes_key_wrap(new_kek, fresh_dek)
assert aes_key_unwrap(new_kek, fresh_wrap) == fresh_dek
try:
    AESGCM(recovered_dek).decrypt(fresh_nonce, fresh_ciphertext, None)
except InvalidTag:
    print("Fresh ciphertext rejects the old DEK: True")
else:
    raise AssertionError("Unexpected authentication success")
print("Historical ciphertext remains readable:",
      AESGCM(recovered_dek).decrypt(nonce, ciphertext, None) == plaintext)
```

I ran this with Python's `cryptography` 50.0.0. The output was:

```text
Old wrapper opens unchanged ciphertext: True
Fresh ciphertext rejects the old DEK: True
Historical ciphertext remains readable: True
```

Both wrapping keys here are symmetric and both use the same standard wrapping primitive. This is deliberately not a post-quantum encryption scheme or an implementation of an attack. It isolates one property of envelope replacement: changing the wrapper, without changing the wrapped key, does not invalidate another wrapper for that key. The availability of the old KEK is an assumption in the experiment.

Re-encrypting with a fresh DEK changes which key protects the new ciphertext. It still cannot undo exposure of a previous ciphertext and its old wrapper. The past is not a mutable database row.

Cloud KMS makes a related operational distinction in its [re-encryption documentation](https://docs.cloud.google.com/kms/docs/re-encrypt-data): rotating a key does not automatically re-encrypt the data already protected by it.

### Think in dependencies, not algorithms

I would represent this as a small graph maintained alongside a conventional cryptographic inventory:

```text
                     old protection mechanism
                               |
                       historical wrapper
                               |
                               v
new wrapper -----------> DEK generation 17
                               |
                   +-----------+-----------+
                   |                       |
              live ciphertext       backup ciphertext
```

A migration removes a dependency only when it eliminates the relevant path through the graph. The diagram describes a cohort of objects sharing an opaque DEK generation identifier, not a recommendation to reuse a DEK indiscriminately across objects.

At minimum, a data-bearing service needs to be able to answer questions like these:

| Field | What it establishes |
| --- | --- |
| Format and crypto profile | How this particular artifact was produced |
| Opaque key-generation ID | Which other artifacts or wrappers depend on the same key |
| Copy and restore locations | Where historical dependencies may survive |
| Confidentiality horizon | How long disclosure would still matter |
| Retirement evidence | Whether a copy was rewritten, expired, destroyed or remains unverified |

I would call this a *cryptographic exposure ledger*. Not a new standard and certainly not a blockchain. Just a versioned record of relationships, observed artifact cohorts and their remaining obligations.

It should contain metadata, not actual keys, plaintext or sensitive identifiers. Even metadata can expose sensitive architecture, so access to it needs to be controlled. It also needs to distinguish copies the organisation can inventory from possible external copies it cannot observe.

An important property of this ledger is that a new cryptanalytic finding can be evaluated against historical records, not just against today's configuration. If we learn that a given protection mechanism should be retired, we can query where it was used, what data depended on it and which copies we have evidence of retiring.

The query is not "find all occurrences of RSA". It is "find all still-sensitive artifact cohorts with a potentially vulnerable protection path, and tell me what evidence we have about each path".

### What would I put in a release gate?

Consider the migration of a single storage service. Rather than a boolean called `pqc_migrated`, I would want separate measurements:

- **Write coverage:** what fraction of newly created artifacts use the intended cryptographic profile?
- **Retirement coverage:** what fraction of in-scope historical artifacts have been rewritten or demonstrably removed, with their old dependencies accounted for?
- **Restore coverage:** have representative backups actually been restored with the intended recovery procedure, without silently reinstating the legacy writer?
- **Unknown coverage:** how many object cohorts, key generations or backup locations could not be classified?

Denominators and scope matter. A hundred percent of the objects you happened to enumerate is not a hundred percent of the objects that exist. Unknown must not be encoded as safe.

The technology to collect this evidence depends on the system. For some applications it might require a manifest in the object format and a storage inventory job. For others, key management audit events, backup catalogs and restore tests are more appropriate. Where third-party systems are involved, evidence may be unavailable.

I would also test the migration itself: create data under the previous version, migrate the application, restore an old snapshot into an isolated recovery environment, and verify that the restore cannot quietly reintroduce the old writer. Then check the ledger's representation of every retained artifact. A compatibility reader may be necessary for a bounded transition; that does not make generating new legacy envelopes acceptable.

These are proposed measurements and tests. The little Python example demonstrates the dependency problem, not the efficacy of an organisation-wide inventory system.

### The date on the finding

[NIST IR 8547](https://csrc.nist.gov/pubs/ir/8547/final), finalised in October 2026, describes the transition away from quantum-vulnerable cryptography. NIST's [crypto-agility white paper](https://csrc.nist.gov/pubs/cswp/39/upd1/considerations-for-achieving-crypto-agility/final) discusses the operational challenge of substituting cryptography while retaining security and availability.

The December disclosure is an additional reminder that the date on which a mathematical weakness becomes known is not the date on which it began to exist. The two companies have not released enough information to calculate what particular systems are affected. We should not invent that information.

But we can make our systems less dependent on being able to predict the next discovery.

Run the static analysis. Build the CBOM. Use the reviewed protocols and standard libraries. Do the migration.

Just don't mark the ticket as done because the final call to the old cryptographic API disappeared from `main`.

The old writer is gone.

Its output isn't.

---

*Cover — Quinten Massys, The Moneylender and his Wife, 1514. Louvre Museum, Paris (INV 1444). Public domain, via [Wikimedia Commons / Web Gallery of Art](https://commons.wikimedia.org/wiki/File:Quinten_Massijs_(I)_-_The_Moneylender_and_his_Wife_-_WGA14281.jpg).*
