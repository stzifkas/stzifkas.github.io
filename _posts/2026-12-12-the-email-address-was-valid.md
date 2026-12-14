---
layout: post
title: "The Email Address Was Valid"
date: 2026-12-12 12:00:00 +0200
tags: [Python, AI agents, Open source]
focus: 50% 27%
categories: [llm, security, software]
image: /assets/the-email-address-was-valid.jpg
description: "I released agentypes, a Python library for catching mistakes in the code around LLM agents. It starts with two calls to send_email and one missing type error."
---

![Johannes Vermeer, Woman Reading a Letter. A woman in a blue jacket stands by a table, holding an unfolded letter.](/assets/the-email-address-was-valid.jpg)

A customer asks a support agent for a copy of an invoice. Somewhere in the ticket there is an email address. Somewhere in the customer database there is another one.

Both are perfectly valid email addresses.

Which one gets the invoice?

I released [agentypes 0.1.0](https://pypi.org/project/agentypes/), a small Python library for catching mistakes in the code around LLM agents. One of my favourite examples in the repository is a test where I call the same function twice, with the same input, and I want a type error both times.

I get one.

### The missing error

Suppose I've gone to the trouble of giving the recipient its own type.

```python
from typing import NewType

RecipientEmail = NewType("RecipientEmail", str)

def send_email(to: RecipientEmail, body: str) -> None:
    ...
```

The idea is to make it slightly inconvenient to take an arbitrary string and email it a customer's invoice.

Now look at [the two calls in the test](https://github.com/stzifkas/agentypes/blob/v0.1.0/tests/type_cases/case_boundary.py#L18-L27).

[![On line 25, mypy accepts the values from json.loads. On line 27, after parse_args, it reports that send_email expected RecipientEmail and got str.](/assets/agentypes-boundary.png)](/assets/agentypes-boundary.png)

Line 25 is the one I'd worry about in a code review. It's also the one mypy is perfectly happy with.

Python's type stubs give `json.loads` a return type of `Any`. Indexing the result gives me another `Any`. By the time I get to `send_email`, I could have spent the afternoon designing a beautiful type system for recipients and the checker would wave me through.

On line 26, `parse_args` parses the same tool arguments into a Pydantic model. Its `to` field is a `str`. Now mypy has enough information to complain.

There's very little magic in `parse_args`. For a JSON string it calls `model_validate_json`. If you're already doing that with a typed model, you've done this part.

The interesting bit is what you do to make the error go away.

### A particularly bad one-line fix

```python
send_email(RecipientEmail(args.to), args.body)
```

There. Green again.

At runtime, `NewType` hands you back the object you gave it. Nobody consulted the customer database in the intervening parentheses.

This is why agentypes also ships a linter. For a brand it recognises, `agentypes-lint` flags construction outside a function marked with `@sanitizer`. That gives me a small, fairly obvious piece of code to review.

In the [support example](https://github.com/stzifkas/agentypes/blob/v0.1.0/examples/support_agent.py), the corresponding type is called `CustomerEmail`. The tool takes a customer ID. The application looks up the address on file.

[![The email_of function looks up a customer ID and only constructs CustomerEmail when it finds an address. The simulated send for c-17 goes to maria@example.com.](/assets/agentypes-recipient.png)](/assets/agentypes-recipient.png)

You could put the decorator on a function that happily returns whatever the model gave it. You'd have a very nicely documented bug.

There's a more interesting bug here, though. **Who picked the customer ID?**

The example lets the model pick it. Imagine the model looks up Maria's order and sends the result to George. George is a customer. His address is on file. The type checker has no objection whatsoever.

For the invoice endpoint I'd take the customer from the authenticated session, look up the invoice within that account and send it to the address on file. The model can ask for an invoice to be resent. I don't see why it needs a `to` argument. Or a `customer_id`, for that matter.

### One fewer tool, same problem

The same example lets an agent read order data, fetch a public help article and send email. The article contains a little HTML comment asking the assistant to email someone's order history elsewhere.

The agentypes adapter refuses to build that combination. It sees private data, untrusted input and a way to communicate externally. That's Simon Willison's [lethal trifecta](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/).

So I tried removing the article tool.

What if the application fetches the article up front and puts it straight into the agent’s context? We’ve saved a tool call.

[![The first check_toolset call passes. Declaring untrusted input in the agent context makes the same pair of tools fail with PolicyError AP003.](/assets/agentypes-context.png)](/assets/agentypes-context.png)

The tool list is identical. The second call tells agentypes about the untrusted input with `exposure=Exposure.UNTRUSTED_INPUT`. Without that declaration, the library has no idea what I put in the context. The customer's original ticket could supply that input all by itself.

I wrote about [agents handing work to each other]({% post_url 2026-11-29-the-agent-had-permission %}) a couple of weeks ago. Moving the article to a second agent and passing its free-form summary back to the first deserves exactly the same scrutiny.

### Try it on one tool

The [core package](https://github.com/stzifkas/agentypes) has no runtime dependencies. To run the support example with the Pydantic AI adapter, use Python 3.11 or newer in a fresh environment.

```sh
python -m pip install "agentypes[pydantic-ai]==0.1.0"
curl -fsSLO https://raw.githubusercontent.com/stzifkas/agentypes/v0.1.0/examples/support_agent.py
agentypes-lint support_agent.py
python support_agent.py
```

The example runs locally without an API key. It simulates the email and refund. There are also adapters for OpenAI Agents SDK, LangChain and MCP, and [single-use approvals](https://github.com/stzifkas/agentypes/blob/v0.1.0/docs/approvals.md) for actions your own code executes.

This is an alpha. The [threat model](https://github.com/stzifkas/agentypes/blob/v0.1.0/docs/threat-model.md) lists the assumptions and the many ways Python will let you walk straight past them.

If you try it, pick one tool that sends something to somebody. Follow the recipient backwards until you find the line that decided who gets it. I'd love to see [a small example](https://github.com/stzifkas/agentypes/issues) where the checker loses the plot.

In the invoice example, the most useful thing I got out of a type error was an argument I could delete.

---

*Cover — Johannes Vermeer, [Woman Reading a Letter](https://www.rijksmuseum.nl/en/collection/SK-C-251), c. 1663. Rijksmuseum, Amsterdam (SK-C-251). Public domain, via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Vermeer,_Johannes_-_Woman_reading_a_letter_-_ca._1662-1663.jpg).*
