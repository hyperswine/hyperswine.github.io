---
sidebar_position: 9
title: "Cooperative CPU-GPU scheduling with Phoenix"
sidebar_label: "Phoenix CPU-GPU scheduling"
slug: /research/phoenix-cooperative-scheduling
date: 2026-12-18
description: "Slack-aware scheduling and workload-dependent deadline discovery for physical AI."
---

# Cooperative CPU-GPU scheduling with Phoenix

*18 December 2026*

Phoenix learns how much delay robotics pipelines tolerate by injecting pauses during simulation, then coordinates CPU and GPU work using remaining slack and memory contention controls.[^1]

## Evidence and limitations

On an edge server running simulated robotic tasks, the authors report 1.8–2.0% late or dropped SLAM frames versus 40–44% under fixed VLA priority, and 95.5% task success versus 86.7% under fixed SLAM priority. These are different baselines. Memory throttling reduced throughput of a memory-intensive vector-search workload by 84% relative to VLA priority. Discovered deadlines are workload-dependent, not certified safety deadlines.[^1]

## Implications for QOS and Sol

Timing-sensitive services may benefit from optional slack awareness: slack equals absolute deadline minus current time minus estimated remaining execution. This can allow best-effort work to use spare capacity, but inaccurate estimates, scheduling overhead and shared-resource contention can undermine the benefit. Keep such policy experimental and separate from the ordinary cooperative actor scheduler. GPU and host interference must be part of any timing contract.

## Prototype

Simulate periodic sensing, mapping, control and best-effort work under round robin, fixed priority and slack-aware policies. Sweep arrival rates and execution overruns. Compare deadline misses, maximum observed scheduling delay, best-effort throughput and overhead. No simulated deadline result should be treated as a hard safety guarantee.

## References

[^1]: Vlad-Petru Nitu, Konstantinos Kanellopoulos, Spiros Galanopoulos, Harsh Songara, Ganesh Ananthanarayanan, Xenofon Foukas, Bozidar Radunovic and Onur Mutlu. *Phoenix: Cooperative CPU-GPU Scheduling with Automatic Deadline Discovery for Reliable Physical AI Pipelines*. Preprint, 11 December 2026. [Paper](https://arxiv.org/abs/2612.19468).
