---
sidebar_position: 5
title: "Verified optimisation with typed SSA: VessaCC"
sidebar_label: "VessaCC and typed SSA"
slug: /research/vessacc-typed-ssa
date: 2026-12-18
description: "A certified compiler architecture and its relevance to resource-preserving optimisation."
---

# Verified optimisation with typed SSA: VessaCC

*18 December 2026*

VessaCC is built on a Lean port of CompCert 3.17. Its typed intermediate representation aligns structurally with LLVM while retaining compatibility with CompCert semantics and lowering. The authors iteratively refine candidate optimisation passes against LLVM output and prove semantic correctness.[^1]

## Evidence and limitations

The preprint reports a geometric-mean speedup of 1.58× over CompCert 3.17 across 209 x86-64 C workloads, and execution time 1.105× that of Clang 20.1.0 at -O1. It establishes machine-checked backward simulation from decoded CompCert C to assembly, not a proof of the frontend parser, physical timing or fuel preservation. Performance is author-reported and concerns the evaluated optimisation scope, not all compiler workloads.[^1]

## Implications for FP-RISC

Typed SSA provides a useful place to make compiler assumptions explicit. Separate semantic equivalence from resource-contract preservation: a pass must retain specified effects and faults, ownership facts, sound cost bounds and scheduling checkpoint limits. Semantic correctness alone cannot establish WCET. Independent validators can be useful even before full formalisation, though testing cannot replace a proof. Reanalysis can reduce optimisation freedom or increase compile time.

## Prototype

Choose three representative local typed-IR transformations. Test semantic equivalence with a reference evaluator, and independently check ownership, bounded work and checkpoint contracts after transformation and lowering. Compare compilation time, code size, executed instructions and charge discrepancies across optimisation configurations.

## References

[^1]: Feiyang Chen, Cong Wang, Fan Long and Haibo Chen. *No Compromise: Performance and Verification in a Certified C Compiler through Typed SSA Refinement*. Preprint, 12 December 2026. [Paper](https://arxiv.org/abs/2612.19713).
