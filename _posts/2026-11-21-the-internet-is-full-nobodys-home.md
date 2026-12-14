---
layout: post
title: "The Internet Is Full. Nobody's Home."
date: 2026-11-21 04:55:00 +0200
tags: [Engineering]
description: "Somewhere, a server is having the busiest day of its life. Nobody visited the website."
categories: [web, software, ai, economics]
---

*HTTP 200. Zero humans. Business as usual.*

Somewhere, a server is having the busiest day of its life.

Ten thousand requests. Beautiful latency. No 5xx errors. Prometheus looks fantastic.

Nobody visited the website.

Well, technically, somebody did. GPTBot, ClaudeBot, Googlebot, three scrapers running from Hetzner, and a Python script whose author forgot to set a rate limit.

The server did its job. The bandwidth bill arrived. The ad revenue didn't.

Welcome to the web in 2026.

## Everybody's crawling, nobody's clicking

Imperva's [2026 Bad Bot Report](https://www.imperva.com/blog/bad-bot-report-2026-bots-agentic-age/) puts automated traffic above **53%** of requests in its observed dataset. [Cloudflare measures a different share](https://blog.cloudflare.com/2026-threat-report/), around 30% on its network.

Different datasets, different detection methods. Neither is a census of the internet.

Also, let's not confuse requests with users. One guy opening a Next.js website can generate enough HTTP traffic to qualify as a small DDoS. Meanwhile, one crawler can fetch a million pages without a single person seeing them.

But something genuinely new is happening.

The old crawler economy was basically:

~~~text
Google crawls your page
        ↓
Google indexes your page
        ↓
Someone searches
        ↓
Someone clicks
        ↓
Your server gets a human
~~~

A slightly parasitic arrangement, sure, but at least the parasite occasionally brought friends.

Now:

~~~text
Agent fetches your page
        ↓
Extracts the useful bits
        ↓
Answers the user
        ↓
User goes back to watching YouTube
~~~

Same information delivered. Zero referrals.

Cloudflare actually measures this with its *crawl-to-refer ratio*: crawler requests divided by visits referred back to websites.

In its [2025 analysis](https://blog.cloudflare.com/radar-2025-year-in-review/), some AI crawler ratios reached thousands, sometimes tens of thousands, of requests per referral.

The metric is imperfect. Training crawls, user-directed retrieval, and search referrals don't necessarily belong to the same workflow. Referrer headers also miss plenty of traffic.

Still, the direction is pretty obvious. We're increasingly building products that consume the web without sending people back to it.

And publishers are starting to notice that citations don't pay for PostgreSQL.

## robots.txt was a gentlemen's agreement

The web's original bot-control mechanism remains wonderfully stupid.

~~~text
User-agent: SomeBot
Disallow: /please-dont/
~~~

That's it.

[RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html) standardizes the Robots Exclusion Protocol. It doesn't enforce anything. No authentication, no access control, no cryptographic proof. It's basically a note on your front door saying "please don't come in."

Which was fine when major crawlers had commercial incentives to behave.

Now consider an ordinary request:

~~~http
GET /articles/linux-networking HTTP/1.1
Host: example.com
User-Agent: Mozilla/5.0
~~~

Who sent it?

A human browsing Firefox? A scraping service? An agent researching something for its owner? Some dude with `requests` and a residential proxy?

HTTP doesn't know. And that `User-Agent` header is about as trustworthy as a LinkedIn job title.

You can use behavioral fingerprinting, IP reputation, TLS characteristics, rate limits, JavaScript challenges. All useful. All imperfect.

And here's the annoying bit: **sometimes the bot is your customer.**

If I send an agent to compare insurance policies, it's acting on my instructions. Blocking it because it isn't dragging a mouse across your cookie banner is arguably terrible UX.

So the problem isn't simply bot detection anymore.

It's delegation.

Who owns the client? Who authorized the request? What can it access? Can it buy something? Can it agree to terms? Can it reuse the data?

None of that fits inside `User-Agent: GoodBot`.

There is already [IETF work on cryptographically authenticated bot traffic](https://datatracker.ietf.org/doc/html/draft-ietf-webbotauth-httpsig-protocol-01), using HTTP Message Signatures to help identify automated clients.

Great. Now we can verify which bot is scraping us.

We still have to decide whether we want it there.

Authentication isn't authorization. And authorization isn't a business model.

## The economics are getting weird

Suppose you run a documentation website.

Your revenue roughly depends on humans visiting, subscribing, buying something, or eventually using your product. Your costs depend on servers, bandwidth, maintenance, and the poor bastard maintaining those docs.

Now an AI service crawls everything, answers users directly, and sends back a fraction of the traffic.

Your content is still useful. Arguably more useful than before.

Your ability to monetize it may have just decreased.

This isn't guaranteed. An agent completing a purchase could be worth much more than a hundred human page views. A paid API handles machine customers perfectly well.

The problem is that we built much of the public web around **monetizing human attention**, while increasingly consuming its contents through software that bypasses that attention.

Cloudflare's [Pay Per Crawl](https://blog.cloudflare.com/introducing-pay-per-crawl/) is one attempt to patch the economics: identify crawlers and charge for access.

Reasonable idea. Also a potential nightmare.

Do we charge per HTTP request? Per extracted document? Per answer? What if five sources contribute to one response? What about public-domain material? Wikipedia? A random forum post from 2009 explaining why your obscure kernel module crashes?

And who gets to negotiate?

The New York Times has lawyers. The guy maintaining an extremely useful open-source documentation site has a GitHub Sponsors button and chronic sleep deprivation.

Great negotiating position.

## The web is turning into a backend

The really strange possibility is that the public web keeps growing while fewer people actually experience it directly.

Websites become data sources. Agents become clients. The browser becomes an implementation detail.

For lots of tasks, that's genuinely better. Nobody enjoys opening twelve SEO-infested pages to find a configuration flag.

But somebody still has to write the documentation, maintain the databases, moderate the forums, investigate the bugs, and publish the information.

A crawler can replicate an article. It cannot automatically replace the conditions that produced it.

So maybe the next big web infrastructure problem isn't faster HTTP, better scraping, or smarter agents.

It's working out how machine-mediated access can coexist with an internet that people still have reasons to contribute to.

In the meantime, the server logs look fantastic.

~~~text
200 OK
200 OK
200 OK
200 OK
200 OK
~~~

Five successful requests.

Four bots and a monitoring probe.

Nobody's home.
