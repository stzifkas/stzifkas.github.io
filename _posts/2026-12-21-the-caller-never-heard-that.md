---
layout: post
title: "The Caller Never Heard That"
date: 2026-12-21 10:00:00 +0200
tags: [Conversational AI, Voice agents, Distributed systems]
categories: [llm, software]
image: /assets/the-caller-never-heard-that.jpg
description: "A voice agent can generate a sentence that the caller never hears. What should the backend remember?"
---

![Johannes Vermeer, Girl Interrupted at Her Music. A young woman looks toward the viewer while a man pauses beside her.](/assets/the-caller-never-heard-that.jpg)

A voice agent is explaining the conditions of an appointment cancellation.

The customer interrupts halfway through.

The agent stops speaking, answers the new question and eventually transfers the call to a human.

The receiving operator gets a summary indicating that the cancellation conditions have already been explained.

Except they haven't.

The model generated the explanation. The speech synthesizer produced it. The telephony infrastructure buffered it.

The customer never heard the second half.

This is a hypothetical scenario, but the architectural problem behind it is very real.

### A conversation is not a transcript

On December 18, OpenAI [announced updates to GPT-Live-1.2](https://developers.openai.com/api/docs/changelog), including live video input, additional voices, configurable speech eagerness and audio input for delegated Responses work.

These capabilities make conversational systems more expressive. They also make their internal state increasingly interesting.

Consider a conventional voice pipeline:

```text
Caller
  -> Speech recognition
  -> Turn detection
  -> Language model
  -> Speech synthesis
  -> Telephony buffer
  -> Caller
```

Each component has its own understanding of progress.

The language model might have finished generating a response while the caller is still listening to its opening sentence.

The speech synthesizer might have completed its work while several seconds of audio remain buffered.

A conversation summary produced at that moment can contain information that has never reached the other participant.

In a text application, we can often get away with treating the assistant message as the unit of communication.

In voice, that abstraction leaks.

### The three versions of a sentence

<svg viewBox="0 0 350 220" width="100%" role="img" aria-label="Illustrative response timeline. The caller interrupts at approximately two seconds, even though more audio has been generated and buffered." xmlns="http://www.w3.org/2000/svg">
  <title>Illustrative response timeline</title>
  <text x="12" y="18" font-size="11" font-weight="bold" fill="currentColor">Illustrative response timeline</text>
  <text x="12" y="61" font-size="11" fill="currentColor">Generated</text>
  <rect x="101" y="48" width="235" height="20" rx="3" fill="#64748b" opacity=".65"/>
  <text x="12" y="107" font-size="11" fill="currentColor">Buffered</text>
  <rect x="101" y="94" width="235" height="20" rx="3" fill="currentColor" opacity=".06"/>
  <rect x="101" y="94" width="175" height="20" rx="3" fill="#64748b" opacity=".65"/>
  <text x="12" y="153" font-size="11" fill="currentColor">Played</text>
  <rect x="101" y="140" width="235" height="20" rx="3" fill="currentColor" opacity=".06"/>
  <rect x="101" y="140" width="90" height="20" rx="3" fill="#64748b" opacity=".65"/>
  <path d="M191 33 V174" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="191" y="189" font-size="11" text-anchor="middle" fill="#dc2626">Caller interrupts</text>
  <path d="M101 201 H336" stroke="currentColor" opacity=".4"/>
  <text x="101" y="215" font-size="9" fill="currentColor">0 seconds</text>
  <text x="336" y="215" font-size="9" text-anchor="end" fill="currentColor">5 seconds</text>
</svg>

There are at least three different versions of an assistant response:

- The content the model intended to communicate.
- The audio submitted to the playback infrastructure.
- The portion that the infrastructure actually played.

Even the third version doesn't prove that the caller understood the message.

These distinctions already exist in some realtime APIs.

OpenAI's [Realtime conversation documentation](https://developers.openai.com/api/docs/guides/realtime-conversations) describes how interrupted responses must be truncated to remove unplayed audio from conversation state. WebSocket clients are responsible for reporting the playback position, while WebRTC and SIP connections support server-managed truncation.

LiveKit's [turn-handling documentation](https://docs.livekit.io/agents/logic/turns/) describes comparable conversation-history correction, alongside mechanisms for distinguishing interruptions from backchannel speech and recovering from false interruptions.

The interesting question is what happens outside those frameworks.

Does the CRM know?

Does the escalation service know?

Does the summarization pipeline know?

### An acknowledgement that acknowledges two things

Twilio's bidirectional Media Streams protocol provides a particularly useful example.

An application can submit audio and subsequently send a `mark` message. Twilio returns a corresponding event when playback completes.

However, clearing buffered audio also causes outstanding marks to be returned.

The [protocol documentation](https://www.twilio.com/docs/voice/media-streams/websocket-messages) explicitly describes both behaviours.

A backend that treats every returned mark as confirmation of successful playback can therefore misclassify discarded audio as delivered audio.

The event itself is valid.

The interpretation is wrong.

A production integration needs to track outstanding marks, interruptions and buffer-clearing operations together. Marks racing with a clear operation may require conservative classification when the precise playback boundary cannot be established.

This isn't a language-model problem.

It's an acknowledgement protocol problem.

### Speech should have delivery semantics

We already distinguish between queued, transmitted and acknowledged messages in distributed systems.

Perhaps voice agents need a similar distinction at the application layer.

Consider the following proposed event model:

```json
{
  "utterance_id": "utt_42",
  "generation": 7,
  "generated_ms": 4800,
  "submitted_ms": 3200,
  "confirmed_playback_ms": 1600,
  "delivery_status": "interrupted",
  "semantic_units": [
    {
      "id": "appointment_date",
      "status": "played"
    },
    {
      "id": "cancellation_conditions",
      "status": "unconfirmed"
    }
  ]
}
```

The application maintains a record of what was intended, what was submitted and what can conservatively be considered played.

For important information, the semantic units matter more than the raw audio duration.

Playing the first 80% of a sentence doesn't necessarily communicate 80% of its meaning.

Consider:

> You can cancel the appointment without a charge, provided that...

The missing words may contain the entire condition.

For consequential disclosures, one approach would be to render independently identifiable semantic units, track their playback boundaries and require explicit acknowledgement when the workflow demands it.

This would be an application-level design, not a guarantee provided by a speech model.

### Interruption is a concurrency event

A caller interruption doesn't merely change the conversational turn.

It changes which asynchronous operations are still relevant.

A speech synthesis task may still be running. A model may still be streaming tokens. A tool call may still be executing.

LiveKit's [function-tool documentation](https://docs.livekit.io/agents/logic/tools/definition/) makes an important distinction here: interrupting an agent does not necessarily cancel the underlying tool work.

That distinction should survive throughout the backend.

One implementation could associate each conversational turn with a monotonically increasing generation identifier:

```python
async def publish_audio(chunk, generation):
    async with session.output_lock:
        if generation != session.generation:
            return

        await media_gateway.enqueue(
            audio=chunk,
            generation=generation,
        )
```

On interruption, the session advances its generation, invalidates obsolete output and clears the corresponding playback queue.

The example is intentionally simplified. The media gateway must enforce ordering or generation checks as well. A local Python check alone cannot eliminate races across network boundaries.

External tool operations require separate treatment. A committed booking cannot be undone simply because the speech announcing it was interrupted.

Conversational cancellation and business-operation cancellation are different things.

### What should a human receive?

Imagine the escalation service receives this summary:

```json
{
  "intent": "cancel_appointment",
  "conditions_explained": true
}
```

Where did that Boolean come from?

A generated transcript?

A model's summary?

A playback event?

An explicit customer acknowledgement?

These are not interchangeable.

A more useful handoff contract might be:

```json
{
  "intent": "cancel_appointment",
  "business_state": "awaiting_confirmation",
  "disclosures": {
    "appointment_date": "played",
    "cancellation_fee": "unconfirmed"
  },
  "caller_confirmation": "not_received"
}
```

The receiving operator now knows which part of the conversation needs to be completed.

The same representation can be used by another automated agent.

Instead of transferring only conversational context, we transfer the state of communication itself.

### Measuring what never arrived

Voice-agent evaluation frequently emphasizes latency, transcription accuracy, interruption responsiveness and task completion.

I would add another family of measurements.

| Proposed metric | What it measures |
|---|---|
| Undelivered claim rate | Generated statements incorrectly treated as communicated |
| Disclosure completion | Required semantic units confirmed as played |
| Stale audio rate | Obsolete output played after interruption |
| Handoff inconsistency | Transferred state that disagrees with delivery evidence |
| Repair latency | Time required to resolve an interrupted disclosure |

A practical experiment would introduce controlled interruptions at different points within generated responses.

Delay playback acknowledgements. Reorder asynchronous callbacks. Simulate buffer clears. Introduce false interruptions and incomplete transcripts. Transfer the conversation to another agent while audio remains queued.

Then compare the resulting handoff state against instrumented playback evidence.

These are proposed experiments and metrics, not reported production results.

The objective is to evaluate whether the system understands the difference between saying something and successfully communicating it.

### The missing participant

There is a tendency to describe conversational AI as a model with a voice.

In production, it is closer to a distributed communication system with a model inside it.

The distinction matters.

A better language model may produce a perfectly appropriate explanation. A faster speech synthesizer may render it beautifully. A more sophisticated turn detector may interrupt it at precisely the right moment.

And the backend can still record something that never happened.

The conversation belongs to two participants.

Our state machines should remember both.

---

*Cover — Johannes Vermeer, Girl Interrupted at Her Music, c. 1658–1661. The Frick Collection, New York. Public domain, via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Johannes_Vermeer_-_Girl_Interrupted_at_Her_Music_-_WGA24648.jpg).*
