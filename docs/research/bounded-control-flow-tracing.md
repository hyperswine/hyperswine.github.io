---
sidebar_position: 8
title: "Bounded control-flow tracing for execution validation"
sidebar_label: "Bounded control-flow tracing"
slug: /research/bounded-control-flow-tracing
date: 2026-12-18
description: "Fixed-capacity diagnostic traces and the cost of measuring execution."
---

# Bounded control-flow tracing for execution validation

*18 December 2026*

Grätz and Hähnle describe source-level control-flow recording without full memory-state snapshots, offering fixed-size ring buffers, online compression and trace-guided symbolic execution.[^1]

## Evidence and limitations

Their evaluation (§3) reports median ring-buffer time overhead of 45%, below 5% for 519.lbm and 544.nab, and 181% for 525.x264. These are workload-specific instrumentation overheads, not FP-RISC projections. A bounded ring buffer limits retained storage, but not necessarily CPU cost; overwritten events also limit historical coverage. A trace cannot prove that other execution paths are unreachable.[^1]

## Implications for FP-RISC and QOS

A minimal resource trace could use fixed-width binary event records for scheduling checkpoints, yields, allocation, reclamation and faults. Keep uninstrumented reference timing, lightweight tracing and diagnostic tracing separate. For the ±5% empirical WCET tightness objective, the trace must not silently become the timing baseline; no measured maximum constitutes a proven WCET.

## Prototype

On the FPGA RISC-V target and suitable ESP32 configurations, compare the three build configurations using the same bounded workloads. Measure cycles per event, maximum uninterrupted instrumentation work, trace retention, dropped/overwritten events and diagnostic usefulness. Charge buffer storage and event writing against explicit resource limits.

## References

[^1]: Lukas Grätz and Reiner Hähnle. *Control Flow Trace Recording for Debugging, Testing, and Partial Verification* (extended manuscript), 11 December 2026. [Paper](https://arxiv.org/abs/2612.18879).
