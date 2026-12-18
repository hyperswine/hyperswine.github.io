---
sidebar_position: 6
title: "Finaliser lifetime invariants in Pony"
sidebar_label: "Pony finaliser lifetimes"
slug: /research/pony-finaliser-lifetimes
date: 2026-12-18
description: "A developer audit highlights the need for restricted cleanup and explicit ownership."
---

# Finaliser lifetime invariants in Pony

*18 December 2026*

Pony's 13 December development report describes ongoing work on type-system and runtime soundness, including finaliser access to fields whose referents may already have been collected. The developers propose limiting field access while preserving the ability to release foreign resources.[^1]

## Evidence and limitations

This is a first-party account of an agreed design direction, not a released fix or a formal proof. It does not provide performance measurements. Pony's garbage collector and reference capabilities differ from FP-RISC's memory model; what transfers is the lifetime obligation, not necessarily its mechanism.

## Implications for FP-RISC and QOS

Explicitly specify what is valid during region exit, reference-counted message destruction and foreign-handle release. Prefer explicit ownership and close operations over unrestricted user-defined finalisers when possible. Cleanup should not resurrect released objects, re-enter arbitrary services or use references whose lifetimes have ended. Restricting finalisation reduces expressiveness but makes lifetime and timing obligations easier to define. Existing actor-message lifetime tracking should be the first focus; this is not a proposal to reinstate general-purpose ARC.

## Prototype

Build a lifecycle test matrix for explicit close, cancellation, ownership transfer, region exit and reference-count transitions in the applicable profiles. Use mock foreign handles to check exactly-once release and validity while an operation is outstanding. Measure retained memory, resource leaks and longest cleanup interval.

## References

[^1]: Pony project. [Last Week in Pony — December 13, 2026](https://www.ponylang.io/blog/2026/12/last-week-in-pony---december-13-2026/), 13 December 2026.
