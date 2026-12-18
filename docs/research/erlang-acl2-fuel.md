---
sidebar_position: 3
title: "Fuel-bounded evaluation of reactive Erlang programs"
sidebar_label: "Erlang and evaluation fuel"
slug: /research/erlang-acl2-fuel
date: 2026-12-18
description: "How a continuation-based executable semantics supports reasoning about bounded computations in long-lived actors."
---

# Fuel-bounded evaluation of reactive Erlang programs

*18 December 2026*

Bora and Greenstreet separate an Erlang AST evaluator from a scheduler in ACL2. Each process retains an explicit continuation, while the scheduler chooses interleavings at externally visible operations. A fuel parameter bounds the evaluator itself, allowing ACL2 to reason about reactive programs that are not designed to terminate.[^1]

## Evidence and limitations

For the recursive sum of natural numbers through nonnegative integer n, §4.1 proves that initial fuel of at least 8 × (n + 1) suffices and that the result is n × (n + 1) / 2. The bound was derived manually, not inferred by a general analyser. These are evaluator steps, not machine instructions. Their parallel reduction example establishes properties under the modeled execution, not universal termination or a production scheduler's latency guarantee.[^1]

## Implications for FP-RISC and QOS

Separate scheduling fuel (replenished on dispatch) from a computation's optional total work budget and recursion depth guard. A service can be long-lived while individual operations are bounded. The model must specify what happens on yield, fault and cancellation; a scheduling yield must not reset a declared total work limit. The extra state and checks have costs, and a sufficiently precise abstract cost is not necessarily a sound hardware timing bound.

## Prototype

Build a small executable semantics for typed IR, modeling continuations, actor turns and faults. Compare results and specified faults against compiled executions; measure fuel consumed, maximum uninterrupted work, guard overhead and continuation memory. Start with folds and bounded recursion, then extend to request handlers. Use the evaluator as a reference rather than a replacement for the production runtime.

## References

[^1]: Kuter Bora and Mark R. Greenstreet. *Erlang in ACL2: A Continuation-Passing Style Evaluator*. ACL2 Workshop, EPTCS 459, pp. 167–181, 3 December 2026. [Paper](https://arxiv.org/abs/2612.05751), [DOI](https://doi.org/10.4204/EPTCS.459.12), [artifact](https://github.com/KuterBora/Erlang-in-ACL2).
