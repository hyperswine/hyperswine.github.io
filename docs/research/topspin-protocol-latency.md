---
sidebar_position: 7
title: "Probabilistic performance analysis of protocols with TOPSPIN"
sidebar_label: "TOPSPIN protocol latency"
slug: /research/topspin-protocol-latency
date: 2026-12-18
description: "Choreographic models for reasoning about latency across distributed services."
---

# Probabilistic performance analysis of protocols with TOPSPIN

*18 December 2026*

TOPSPIN represents distributed protocols as global descriptions of interactions with probabilistic channel metadata. Its analysis extracts probabilistic terms and offers exact inference, sampling, and abstract interpretation as different backends.[^1]

## Evidence and limitations

The authors evaluate published benchmarks, literature case studies and systems involving implicit communication. The abstract interpreter supports about 32% of the case studies because its soundness requires independent probabilistic terms. The exact approach may be computationally expensive and Monte Carlo estimates do not prove worst-case guarantees (§5). Models must reflect the actual scheduler and shared interference.[^1]

## Implications for QOS

The client/service/driver transaction choreography is a natural place to record processing, queueing, communication, retry and timeout costs. Distinguish a conditional hard upper bound from a latency distribution and from empirical observations. A sequential sum of upper bounds is sound only if every relevant stage, including interference, is bounded. Shared workers or links can correlate delay; assuming independence without justification can distort tail latency.

## Prototype

Build an offline analyser for a small transaction protocol with explicit stages and finite retries. Compare a deterministic bound, simulation and measured trace distributions. Track median, p95, p99, maximum observed delay and analysis cost. Include correlated contention in simulated workloads. Start with observation rather than adding a new runtime scheduling mechanism.

## References

[^1]: Steven Baldasty, Ernest Hyun, Quinn Grier, Will Yang, Christian Skalka and Joseph P. Near. *TOPSPIN: A Domain-Specific Choreographic Language for Performance Analysis of Distributed Systems*. Preprint, 15 December 2026. [Paper](https://arxiv.org/abs/2612.24808).
