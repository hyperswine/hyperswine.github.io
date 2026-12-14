---
sidebar_position: 1
title: "Operating systems: what the research record says"
sidebar_label: Operating systems (Dec 2026)
slug: /research/operating-systems-2026
date: 2026-12-14
description: A cited survey of formal verification, exokernels, capabilities, concurrency models and scheduling, with the measured results behind each.
---

# Operating systems: what the research record says

*14 December 2026 · Jasen Qin*

Operating systems research has a long memory. Ideas such as capabilities, message passing and proportional-share scheduling were worked out decades ago, set aside, and then came back when hardware, languages or proof tools caught up. This report goes through six of those threads and asks the same question of each: what did people actually build, what did they measure, and what did it cost?

I am writing this as background for QOS and the wider Quanti stack, so the emphasis is on lessons a small kernel project can use. The threads are:

1. Microkernel IPC, from Mach to L4 and seL4
2. Formal verification of kernels and systems code
3. Exokernels, library operating systems and unikernels
4. Capabilities, in software and in hardware
5. Concurrency models: actors, message passing and shared memory
6. Scheduling, including randomised and microsecond-scale schedulers

**A note on method.** The numerical results below come from the cited papers, reports and official documents. I distinguish benchmark results from estimates, and include the workload, hardware or proof scope where it affects how to read the number. A 1993 cycle count on a 486 and a 2013 cycle count on a Haswell measure different machines, not just different kernels. Where I couldn't find a primary figure for a well-known claim, I left the claim out.

## 1. Microkernel IPC: from Mach to L4

Microkernels can move services such as file systems, drivers and networking into user-level servers. Requests across those boundaries put inter-process communication (IPC) on the critical path. In 1993, Liedtke put a typical short-message transfer at about 100 µs on a 50 MHz processor. That cost was one reason researchers considered moving services back into the kernel[^1].

Liedtke's redesign cut short-message IPC to 5 µs. His 1993 paper called the prototype L3 and reported gains over Mach ranging from a factor of 22 for 8-byte messages to a factor of 3 for 4 KB messages[^2]. Heiser and Elphinstone group that early result with original L4 in their 20-year retrospective, which tabulates one-way, cross-address-space IPC across the family[^3]. Here are a few rows:

| Kernel | Year | Processor | Cycles | Time |
| --- | --- | --- | --- | --- |
| Original L4 (then called L3) | 1993 | 486 DX50, 50 MHz | 250 | 5.00 µs |
| Original L4 | 1997 | Pentium, 160 MHz | 121 | 0.75 µs |
| Pistachio | 2005 | Itanium 2, 1.5 GHz | 36 | 0.02 µs |
| seL4 (unverified fast path) | 2013 | ARM11, 532 MHz | 188 | 0.35 µs |
| seL4 | 2013 | Core i7 4770 (Haswell), 3.4 GHz | 301 | 0.09 µs |

The measured time fell from 5 µs on a 486 to below a microsecond on several later systems, but cycle counts did not follow a steady trend. The full table ranges from 36 cycles for Pistachio on Itanium 2 to 2,000 for Hazelnut on a Pentium 4. Hazelnut took 273 cycles on a Pentium II[^4], so neither clock rate nor kernel design alone explains the differences.

Fast IPC also had to show up in whole-system performance. Härtig et al. ported Linux to run as a user-level server on L4 (L4Linux). On the AIM benchmarks, its maximum throughput was only 5% lower than native Linux, while the penalty was 5 times higher for an in-kernel version of MkLinux on a Mach-derived kernel and 7 times higher for a user-level MkLinux[^5]. The lesson the authors drew is that a conventional OS personality can run efficiently on a microkernel, but only if the microkernel itself is fast.

L4 descendants did reach production. Heiser and Elphinstone report deployments in the billions, citing a 2012 OK Labs announcement of 1.5 billion mobile-device shipments[^6]. The same retrospective notes that virtualised Linux became the de facto middleware for many L4 systems, which pushed later designs such as NOVA and the OKL4 Microvisor towards virtualisation as a primary concern[^7].

## 2. Formal verification

### seL4: the reference point

seL4 is still the reference point for full functional-correctness verification of a general-purpose kernel. The 2009 paper describes a kernel of 8,700 lines of C and 600 lines of assembler. The C-level proof assumed the correctness of the compiler, assembly, boot code and hardware. The roughly 200,000 lines of Isabelle script include the framework, libraries and generated proofs[^8].

The effort breakdown is unusually candid[^9]:

- About 2 person-years went into the Haskell prototype, and the C implementation took about 2 person-months, for 2.2 person-years of kernel development in total.
- The proof cost about 20 person-years. Around 9 of those went into reusable frameworks, proof tools, automation and libraries, and the seL4-specific proof took 11 person-years.
- The authors estimated that verifying a similar new kernel with the same method would take about 6 person-years of proof, or 8 in total with the kernel. They note this is about twice the SLOCCount estimate (4 person-years) for building a comparable kernel the traditional way without proofs.

By 2014 the team was maintaining a verified code base of the order of 10,000 lines of code, with 480,000 lines of Isabelle proofs and specifications[^10]. That larger body of proofs also covers stronger guarantees, including security properties and binary correctness for the configuration studied. The change in line count is not a measure of maintenance cost alone.

The 2009 paper measured 224 cycles for one-way IPC on an optimised, then-unverified C fast path. The 2014 follow-up reports that verification exposed corner cases. The fixes raised the cost to 259 cycles, and later optimisation brought the verified path down to 227. The 188-cycle ARM11 result in the earlier table is from an unverified version[^11].

### Concurrency and automation

Later work went in two directions: verifying harder things (concurrency, distributed systems), and making verification cheaper.

**CertiKOS** tackled concurrency. Gu et al. verified mC2, a concurrent kernel written in 6,500 lines of C and x86 assembly that runs on stock multicore x86 and can boot multiple Linux guests. The concurrency proof effort took less than 2 person-years, and the authors describe it as the first proof of functional correctness of a complete, general-purpose concurrent OS kernel with fine-grained locking[^12].

**Hyperkernel** went for automation instead. Nelson et al. redesigned the xv6 teaching kernel's interface so that every system call is finite (no unbounded loops or recursion), which makes it amenable to automated reasoning with an SMT solver. They verified 50 trap handlers in total, including system calls, with Z3, and verification finishes in about 15 minutes on an 8-core machine. The price is scope: the prototype is uniprocessor only[^13]. The design leans on exokernel ideas, making user space choose resources explicitly so the kernel only has to check them[^14]. Lattuada et al. note that this style yields very low proof-to-code ratios, citing 0.03:1 for Hyperkernel[^15].

**IronFleet** applied the same automated-verifier approach (Dafny on Z3) to distributed systems: a Paxos-based replicated state machine (IronRSL) and a sharded key-value store (IronKV), with both safety and liveness proofs[^16]. The effort figures[^17]:

- The ratio of proof annotation to executable code at the implementation layer was 3.6 to 1.
- The trusted top-level specifications are short: 85 source lines for IronRSL and 34 for IronKV.
- Building the methodology and both systems took approximately 3.7 person-years.
- IronRSL's peak throughput was within 2.4× of an unverified baseline.
- A full serial verification build took about six hours, but with per-file parallel verification in the cloud, developers rarely waited more than 6–8 minutes.

### The Rust generation: Verus and Atmosphere

**Verus** brings SMT-based verification to Rust. Its SOSP 2024 evaluation spans distributed systems, an OS page table, a NUMA-aware replication library, a crash-safe storage system and a concurrent memory allocator, together comprising 6.1K lines of implementation and 31K lines of proof. On its comparison benchmarks the paper reports verification times 3–61× faster than the tools it tested against[^18].

**Atmosphere** is a verified kernel built with Verus. Its authors report that developing and verifying 6K lines of executable code took less than 2.5 person-years, of which about 1.5 went into developing the verified parts and about one into the unverified parts. The average proof-to-code ratio is 3.32:1, and verification completes in less than 20 seconds on a modern laptop[^19].

### What the numbers say

Several later projects report lower effort than the original seL4 proof. The figures compare different kinds of work, not the price of proving the same kernel over time:

| System | Year | Verified code | Effort | Proof : code |
| --- | --- | --- | --- | --- |
| seL4 | 2009 | 8,700 lines of C (assembly assumed) | 11 py seL4-specific (+9 py tools) | 200K lines Isabelle total |
| IronFleet | 2015 | two distributed systems | about 3.7 py | 3.6 : 1 |
| CertiKOS mC2 | 2016 | 6,500 C + asm | less than 2 py (concurrency) | (not reported as a ratio) |
| Hyperkernel | 2017 | 50 trap handlers total | not comparable | 0.03 : 1, as cited by Verus |
| Atmosphere | 2025 | 6K lines Rust | less than 2.5 py total | 3.32 : 1 |

The seL4 row counts kernel-specific proof work separately from tools; CertiKOS counts the work to support concurrency; IronFleet and Atmosphere report broader project effort. The proof guarantees and trusted components differ too. Reusable tools, solver automation and interfaces designed for verification all helped in individual projects, but the table cannot tell us how much each contributed.

## 3. Exokernels, library OSes and unikernels

The exokernel argument is that a kernel should only multiplex hardware securely and leave abstractions such as virtual memory, IPC and file systems to untrusted libraries linked into each application. The original prototype, Aegis with the ExOS library OS, backed this with microbenchmarks against Ultrix, a mature monolithic UNIX[^20]:

- Most primitive kernel operations, such as exception handling and protected control transfer, were 10 to 100 times faster than in Ultrix.
- Application-level virtual memory and IPC were 5 to 40 times faster than Ultrix's kernel primitives.
- Compared with state-of-the-art implementations from the literature, the prototype was at least five times faster at exception dispatch and IPC.

The follow-up on the Xok exokernel answered the obvious objection about real applications. Most unmodified UNIX applications performed comparably on Xok/ExOS and on FreeBSD or OpenBSD, and some ran up to four times faster. Cheetah, an HTTP server with its own file system and TCP implementation tuned for HTTP traffic, ran up to eight times faster than the best UNIX HTTP server the authors measured on the same hardware, for documents of 1 KB or less[^21].

That last result is the real exokernel lesson: the big wins came from applications that specialised their own stack, not from running ordinary programs on a thinner kernel.

**Unikernels** take the library-OS idea to the cloud. The MirageOS prototype compiled an application, its OCaml runtime and the OS libraries it needed into a single-purpose Xen VM image. In the DNS benchmark, the initial Mirage implementation served about 40,000 queries per second to BIND 9's 55,000. After memoising responses, Mirage reached about 75,000–80,000 queries per second. The Mirage image was about 200 kB against more than 400 MB for the BIND appliance, but Mirage did not implement all of BIND's features[^22].

**Kernel bypass** is where the idea lives on in production-style systems. Demikernel is a datapath OS that gives applications one interface over different kernel-bypass devices (DPDK, RDMA, SPDK). Its authors report I/O processing latencies of about 50 ns per I/O, with a 17–26% peak-throughput overhead compared with programming the kernel-bypass APIs directly[^23]. Its TCP stack processes an incoming packet and hands it to the waiting coroutine in 53 ns; that is processing and dispatch, not network round-trip time[^24]. In the echo evaluation, the DPDK-based library OS added an average overhead of 125 ns per UDP packet and 200 ns per TCP packet, and the RDMA-based one 250 ns per I/O[^25].

The through-line from Aegis to Demikernel is consistent: when the application knows its workload, moving policy out of the kernel pays. The cost is generality: each specialised stack has to be written, maintained and secured by someone.

## 4. Capabilities

A capability is an unforgeable token that both names an object and grants a right to use it. Capability systems replace ambient authority, where a process can reach anything its user can, with explicit delegation.

### Software capability kernels

**KeyKOS** shows that the model works in production. Its nanokernel had been in production use since 1983, motivated by the security, reliability and 24-hour availability needs of Tymnet hosts. The nanokernel was about 20,000 lines of C and less than 2,000 lines of assembler, and could run in less than 100 KB of memory[^26].

**EROS**, its successor, took on the belief that capabilities and transparent persistence must be slow. Shapiro et al. found that the basic operations of EROS, such as IPC, were generally comparable in cost to semantically similar operations in Linux[^27].

**seL4** is also a capability kernel: Heiser and Elphinstone describe it as a from-scratch, capability-based design chosen because verification seemed infeasible for a code base not designed for it[^28]. Google's **Zircon** kernel (Fuchsia) uses handles in the same spirit: a handle is a process-local integer that refers to a kernel object plus a set of rights, and one process can hold two handles to the same object with different rights[^29].

### Capabilities retrofitted to UNIX

**Capsicum** added a capability mode and capability file descriptors to FreeBSD without replacing the UNIX API. The adoption numbers are its strongest argument[^30]:

- tcpdump could be sandboxed in around ten lines of code, and Chromium got OS-supported sandboxing in about 100 lines. By comparison, the other sandboxing mechanisms the authors surveyed required anything from hundreds of lines of code or policy up to 22,000 lines of C++ in one case.
- Capability-aware system calls were just a few percent slower than their UNIX counterparts, and gzip paid a constant 2.4 ms for running in a sandbox.

The paper also shows what retrofitting involves: the global namespaces have to be closed off one by one. For example, only about 30 of 3,000 sysctl parameters were allowed in capability mode[^31].

### Capabilities in hardware: CHERI

**CHERI** extends a RISC instruction set, the compiler and the OS with hardware capabilities that replace raw pointers, giving fine-grained memory protection and a basis for in-process compartmentalisation. The 2015 paper, prototyped on a 64-bit FPGA soft core with FreeBSD and LLVM, reports multiple orders of magnitude better scalability than compartmentalisation built on the MMU alone[^32].

The case for hardware memory safety starts from how common memory-safety bugs are: Microsoft's Security Response Center reported in 2019 that roughly 70% of the Microsoft vulnerabilities it fixed and assigned a CVE were memory-safety issues[^33]. Arm, working with the University of Cambridge and SRI International, developed a prototype architecture adapting CHERI; the resulting Morello evaluation board was the main output of the UK's Digital Security by Design programme[^34].

The most useful data point for adoption cost is a 2021 study porting an open-source desktop stack (X11, Qt, KDE) to CHERI. Across about 6 million lines of C and C++, the authors changed 0.026% of lines specifically for CHERI, or 0.034% including other porting changes. In a retrospective review of selected vulnerabilities, they estimated likely mitigation rates of 91% for X11, 82% for Qt, 43% for KDE and 100% for the other libraries they studied. The estimates include compartmentalisation as well as memory safety: the KDE figure, for example, relied on compartmentalisation. The study had limited dynamic testing[^35].

Across the software and hardware lines, the experience is the same: capabilities are not inherently slow, and the hard part is the transition. Ambient-authority interfaces and global namespaces have to be found and closed, one at a time.

## 5. Concurrency models

### Actors and CSP

Two formalisms from the 1970s still frame the debate. Hewitt, Bishop and Steiger's actor model treats computation as independent actors that communicate only by sending messages[^36]. Hoare's Communicating Sequential Processes (CSP) makes input and output primitives, with parallel processes communicating by synchronised message passing rather than shared variables[^37].

**Erlang** is the actor model's best-known industrial success. In Armstrong's history, the AXD301 ATM switch project became the largest Erlang project of its time, with over 60 Erlang programmers. Distributed Erlang was first used in a product in 1995 with the AXD301, and the switch's software later grew to a couple of million lines of Erlang plus a large amount of C[^38].

### Message passing inside the OS

Two research systems pushed message passing down into the OS itself.

**Singularity** ran all code as software-isolated processes (SIPs) written in a type-safe language, with communication over typed channels that transfer ownership of data rather than sharing it. Over 90% of the kernel was written in Sing#, and the garbage collector accounted for 48% of the unsafe code that remained[^39]. In the software-only configuration, isolation came from language safety and static checks rather than separate MMU address spaces. The authors also evaluated optional hardware protection domains. Basic costs in the configuration below were lower than on the conventional systems they tested. On an AMD Athlon 64 3000+, the authors measured[^40]:

| Cost in CPU cycles | Singularity | FreeBSD | Linux | Windows |
| --- | --- | --- | --- | --- |
| Minimal kernel API call | 80 | 878 | 437 | 627 |
| Thread yield | 365 | 911 | 906 | 753 |
| Message ping/pong | 1,040 | 13,300 | 5,800 | 6,340 |
| Process creation | 388,000 | 1,030,000 | 719,000 | 5,380,000 |

**Barrelfish** asked what an OS for many-core machines should look like and answered with the *multikernel*: treat the machine as a network of independent cores, share nothing at the lowest level, and run OS services as a distributed system that communicates by messages. Its three design principles are explicit inter-core communication, hardware-neutral structure, and replicated rather than shared state. On cache-coherent machines, Barrelfish used shared memory to transport the messages; the distinction is between sharing a transport and sharing mutable OS state[^41]. Its evaluation found performance comparable with a conventional OS on the hardware of the time, with better scaling potential. In a TLB-shootdown case study, a topology-aware multicast protocol could beat highly optimised shootdown mechanisms on commodity OSes[^42].

### Shared memory, done carefully

Shared memory has not gone away. It has become more disciplined.

**Read-copy update (RCU)** lets readers proceed without locks while updaters publish new versions and wait for pre-existing readers to finish. Uses of the RCU API in Linux grew from none in 2002 to over 6,500 in 2013, and most major kernel subsystems use it[^43].

**Transactional memory**, proposed by Herlihy and Moss as hardware support for lock-free data structures[^44], is the other well-known attempt to make shared memory easier to program. I did not find primary measurements of its use in kernels that I could cite with confidence, so I leave its OS track record as an open question rather than summarise it from secondary sources.

The practical picture is a hybrid. Production kernels run on shared memory but use RCU, per-CPU data and partitioning to avoid contention, while the research systems that went all-in on messages (Singularity, Barrelfish) showed that explicit communication can be competitive or faster when the language or the structure of the system makes it cheap.

## 6. Scheduling

### Proportional share, randomised and deterministic

**Lottery scheduling** gives each client tickets and allocates each quantum by drawing a random ticket, so clients receive resources in proportion to the tickets they hold[^45]. The analysis is simple: with probability p of winning each of n lotteries, the expected number of wins is np with variance np(1−p). For fixed p, the standard deviation relative to the expected allocation shrinks as 1/√n[^46]. Ticket currencies let groups of clients inflate their own allocations without affecting anyone else[^47].

Experimentally, the observed throughput ratios of two Dhrystone tasks over 60-second runs closely tracked their ticket ratios. The one exception was a run where a 10:1 allocation produced an average of 13.42:1[^48]. A tree-based lottery needs only a random number and lg n additions and comparisons to pick a winner, and the unoptimised prototype's overhead was comparable to Mach's standard timesharing policy[^49].

**Stride scheduling** is the deterministic counterpart from the same authors. For lottery scheduling, a client's expected absolute error after n allocations is O(√n). Stride bounds the error between a pair of clients to one quantum, regardless of n; this is a pairwise bound, not a bound of one quantum against the ideal allocation for every client[^50].

**EEVDF** (Earliest Eligible Virtual Deadline First), from a 1995 technical report by Stoica and Abdel-Wahab[^51], combines proportional share with per-request virtual deadlines. Linux uses an EEVDF-derived selection policy for its fair scheduling class:

- CFS, which models an "ideal, precise multi-tasking CPU", was merged in Linux 2.6.23[^52].
- Linux 6.6 introduced EEVDF-style task selection in the fair class[^53], following Peter Zijlstra's 2023 proposal. EEVDF tracks each task's lag, the gap between the CPU time it was owed and what it received[^54].
- Linux 6.12 added delayed dequeue and other EEVDF refinements[^55].

Linux 6.12 also added **sched_ext**, a scheduling class whose policy can be written as a set of BPF programs[^56]. The kernel keeps a safety net: the BPF scheduler can be switched on and off at any time, and the default behaviour is restored whenever an error is detected, a runnable task stalls, or the SysRq-S key sequence is pressed[^57]. In effect, scheduling policy is now pluggable, an exokernel-style move inside a monolithic kernel.

Mature schedulers still have bugs that are hard to see. Lozi et al. found that Linux often broke the basic invariant that ready threads run on idle cores: cores could sit idle for seconds while threads waited in run queues. The bugs caused many-fold slowdowns for synchronisation-heavy scientific applications, 13% higher latency for kernel make, and a 14–23% drop in TPC-H throughput on a widely used commercial database[^58].

### Randomised load balancing

Randomisation matters even more across machines. In Mitzenmacher's supermarket model, each arriving customer samples d servers at random and joins the shortest queue. As the system approaches saturation, the limiting model gives an exponential improvement in expected time in the system from d = 1 to d = 2; d = 3 improves on d = 2 by only a constant factor[^59].

**Sparrow** applied this to cluster task scheduling, adding batch sampling because plain power-of-two choices leaves tail wait times high for parallel jobs. On the authors' 110-machine cluster, the median TPC-H query response time was within 12% of their idealised scheduler[^60].

### Microsecond-scale scheduling

These three systems from 2019–20 treat scheduling as a tail-latency problem at microsecond timescales:

- **Shinjuku** uses virtualisation hardware to make preemption cheap enough to preempt requests as often as every 5 µs, so short requests are not stuck behind long ones. On a RocksDB server handling 99.5% GET and 0.5% SCAN requests, the authors reported up to 6.6× the throughput and 88% lower tail latency against ZygOS. IX was also tested, but those two figures use ZygOS as the baseline[^61].
- **Shenango** reallocates cores between applications every 5 µs using a dedicated IOKernel core. It matched the tail latency and throughput of the ZygOS kernel-bypass stack on memcached, while giving unused cycles to batch work instead of spin-polling[^62].
- **Caladan** replaces resource partitioning with fast core allocation driven by interference signals. Colocating memcached with a garbage-collected best-effort workload, it reduced memcached's 99.9th-percentile latency during garbage collection from 580 ms to 52 µs, about an 11,000× reduction against the tested Parties variant, while keeping CPU utilisation high[^63].

Across thirty years, the pattern is that simple randomised or proportional mechanisms have strong, analysable properties, while the hard engineering is in reacting fast enough and in keeping invariants such as "no idle core while work waits" true in a complex implementation.

## 7. Synthesis

### Lessons

1. **Mechanism costs matter, and so does design.** Reported short-message IPC fell from about 100 µs to well under a microsecond on later systems[^64]. Some newer verified projects reported less effort than the original seL4 proof, though their scope and accounting differed[^65][^66]. Once a mechanism is cheap, what matters is whether the system is designed to use it: whether an interface is finite enough to verify, or whether a service boundary can be expressed as messages.
2. **Design for the proof, not after it.** seL4's Haskell prototype, Hyperkernel's finite interface and IronFleet's concurrency containment all changed the system to make proof tractable[^67][^68]. The seL4 authors report that designing for verification repeatedly led to a better overall design[^69].
3. **Specialisation pays where the workload is known.** Cheetah's specialised stack and Mirage's DNS memoisation show how much workload-specific choices can change a benchmark[^70][^71]. General-purpose systems recover some of this by making policy pluggable, as sched_ext does for scheduling[^72].
4. **Authority should be explicit.** From KeyKOS to Capsicum to CHERI, the measured costs of capabilities are modest[^73][^74][^75]. The real cost is migrating code that relies on global namespaces and ambient authority.
5. **Message passing and shared memory converge.** Production kernels use carefully disciplined shared memory such as RCU[^76]. Research kernels that used messages as their main interface between components showed competitive performance[^77][^78]. A practical kernel can use messages between components and disciplined sharing within one.
6. **Randomness is a feature.** Lottery scheduling and power-of-two choices give provable behaviour with very little state[^79][^80]. Deterministic alternatives (stride, EEVDF) improve accuracy, but the randomised versions remain the simplest to distribute.

### Open questions

- **Verified and fast at once?** seL4's verified ARM IPC fast path reached 227 cycles, close to the earlier unverified result of 224[^81]. Hyperkernel's verification prototype was uniprocessor only[^82]. What does it cost to keep comparable performance and proof coverage as multicore coordination, isolation and timing guarantees are added?
- **What is the right trusted base?** Each verification result trusts something: a compiler, a solver, a hardware model. How should a small project choose which of these to trust, and which to verify?
- **Can capability hardware become the default?** The CHERI desktop pilot suggests that a port can touch relatively few lines[^83], but there is less evidence about the full cost of testing and maintaining it in production.
- **Who owns policy?** sched_ext, kernel bypass and library OSes all move policy towards the application. How do we keep global properties such as fairness, isolation and no idle cores while work waits, once policy is spread across many owners?
- **Microsecond scheduling on commodity kernels.** Shinjuku, Shenango and Caladan rely on dedicated cores, virtualisation tricks or kernel modules. Which of their ideas can a general-purpose kernel adopt?

For QOS, the short version is: keep the kernel interface small and finite enough to reason about, make authority explicit from the start, treat IPC as the critical path, and keep scheduling policy replaceable.

## Notes

## References

1. <a id="ref-bomberger1992"></a>Alan C. Bomberger, Norman Hardy, A. Peri Frantz, Charles R. Landau, William S. Frantz, Jonathan S. Shapiro and Ann C. Hardy. "The KeyKOS Nanokernel Architecture." <em>Proceedings of the USENIX Workshop on Micro-kernels and Other Kernel Architectures</em>, 1992. PDF: <a href="https://css.csail.mit.edu/6.858/2014/readings/keykos.pdf">css.csail.mit.edu</a>
2. <a id="ref-ousterhout2019"></a>Amy Ousterhout, Joshua Fried, Jonathan Behrens, Adam Belay and Hari Balakrishnan. "Shenango: Achieving High CPU Efficiency for Latency-sensitive Datacenter Workloads." <em>16th USENIX Symposium on Networked Systems Design and Implementation (NSDI '19)</em>, 2019. URL: <a href="https://www.usenix.org/conference/nsdi19/presentation/ousterhout">usenix.org</a>
3. <a id="ref-lattuada2024"></a>Andrea Lattuada, Travis Hance, Jay Bosamiya, Matthias Brun, Chanhee Cho, Hayley LeBlanc, Pranav Srinivasan, Reto Achermann, et al. "Verus: A Practical Foundation for Systems Verification." <em>Proceedings of the 30th ACM Symposium on Operating Systems Principles (SOSP '24)</em>, 2024, pp. 438–454. DOI: <a href="https://doi.org/10.1145/3694715.3695952">10.1145/3694715.3695952</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2024/09/Verus.pdf">microsoft.com</a>
4. <a id="ref-baumann2009"></a>Andrew Baumann, Paul Barham, Pierre-Evariste Dagand, Tim Harris, Rebecca Isaacs, Simon Peter, Timothy Roscoe, Adrian Schüpbach and Akhilesh Singhania. "The Multikernel: A New OS Architecture for Scalable Multicore Systems." <em>Proceedings of the 22nd ACM Symposium on Operating Systems Principles (SOSP '09)</em>, 2009, pp. 29–44. DOI: <a href="https://doi.org/10.1145/1629575.1629579">10.1145/1629575.1629579</a>. PDF: <a href="https://sigops.org/s/conferences/sosp/2009/papers/baumann-sosp09.pdf">sigops.org</a>
5. <a id="ref-madhavapeddy2013"></a>Anil Madhavapeddy, Richard Mortier, Charalampos Rotsos, David Scott, Balraj Singh, Thomas Gazagnaire, Steven Smith, Steven Hand and Jon Crowcroft. "Unikernels: Library Operating Systems for the Cloud." <em>Proceedings of the 18th International Conference on Architectural Support for Programming Languages and Operating Systems (ASPLOS '13)</em>, 2013, pp. 461–472. DOI: <a href="https://doi.org/10.1145/2451116.2451167">10.1145/2451116.2451167</a>. PDF: <a href="https://anil.recoil.org/papers/2013-asplos-mirage.pdf">anil.recoil.org</a>
6. <a id="ref-arm_morello"></a>Arm. "Arm Morello Program." Accessed 14 December 2026. URL: <a href="https://www.arm.com/architecture/cpu/morello">arm.com</a>
7. <a id="ref-hoare1978"></a>C. A. R. Hoare. "Communicating Sequential Processes." <em>Communications of the ACM</em> 21(8), August 1978, pp. 666–677. DOI: <a href="https://doi.org/10.1145/359576.359585">10.1145/359576.359585</a>
8. <a id="ref-waldspurger1994"></a>Carl A. Waldspurger and William E. Weihl. "Lottery Scheduling: Flexible Proportional-Share Resource Management." <em>Proceedings of the 1st USENIX Symposium on Operating Systems Design and Implementation (OSDI '94)</em>, 1994. PDF: <a href="https://www.usenix.org/legacy/publications/library/proceedings/osdi/full_papers/waldspurger.pdf">usenix.org</a>
9. <a id="ref-waldspurger1995"></a>Carl A. Waldspurger and William E. Weihl. <em>Stride Scheduling: Deterministic Proportional-Share Resource Management</em>. Technical Memorandum MIT/LCS/TM-528, MIT Laboratory for Computer Science, June 1995. PDF: <a href="https://www.waldspurger.org/carl/papers/stride-mit-tm528.pdf">waldspurger.org</a>
10. <a id="ref-hewitt1973"></a>Carl Hewitt, Peter Bishop and Richard Steiger. "A Universal Modular ACTOR Formalism for Artificial Intelligence." <em>Proceedings of the 3rd International Joint Conference on Artificial Intelligence (IJCAI '73)</em>, 1973. URL: <a href="https://ijcai.org/proceedings/1973/31">ijcai.org</a>
11. <a id="ref-hawblitzel2015"></a>Chris Hawblitzel, Jon Howell, Manos Kapritsos, Jacob R. Lorch, Bryan Parno, Michael L. Roberts, Srinath Setty and Brian Zill. "IronFleet: Proving Practical Distributed Systems Correct." <em>Proceedings of the 25th ACM Symposium on Operating Systems Principles (SOSP '15)</em>, 2015, pp. 1–17. DOI: <a href="https://doi.org/10.1145/2815400.2815428">10.1145/2815400.2815428</a>. PDF: <a href="https://www.andrew.cmu.edu/user/bparno/papers/ironfleet.pdf">andrew.cmu.edu</a>
12. <a id="ref-engler1995"></a>Dawson R. Engler, M. Frans Kaashoek and James O'Toole Jr. "Exokernel: An Operating System Architecture for Application-Level Resource Management." <em>Proceedings of the 15th ACM Symposium on Operating Systems Principles (SOSP '95)</em>, 1995, pp. 251–266. DOI: <a href="https://doi.org/10.1145/224056.224076">10.1145/224056.224076</a>. PDF: <a href="https://pdos.csail.mit.edu/6.828/2008/readings/engler95exokernel.pdf">pdos.csail.mit.edu</a>
13. <a id="ref-fuchsia_handles"></a>Fuchsia project. "Zircon Handles." Fuchsia documentation, accessed 14 December 2026. URL: <a href="https://fuchsia.dev/fuchsia-src/concepts/kernel/handles">fuchsia.dev</a>
14. <a id="ref-hunt2007"></a>Galen C. Hunt and James R. Larus. "Singularity: Rethinking the Software Stack." <em>ACM SIGOPS Operating Systems Review</em> 41(2), April 2007, pp. 37–49. DOI: <a href="https://doi.org/10.1145/1243418.1243424">10.1145/1243418.1243424</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/osr2007_rethinkingsoftwarestack.pdf">microsoft.com</a>
15. <a id="ref-heiser2016"></a>Gernot Heiser and Kevin Elphinstone. "L4 Microkernels: The Lessons from 20 Years of Research and Deployment." <em>ACM Transactions on Computer Systems</em> 34(1), Article 1, April 2016. DOI: <a href="https://doi.org/10.1145/2893177">10.1145/2893177</a>. PDF: <a href="https://trustworthy.systems/publications/nicta_full_text/8988.pdf">trustworthy.systems</a>
16. <a id="ref-klein2014"></a>Gerwin Klein, June Andronick, Kevin Elphinstone, Toby Murray, Thomas Sewell, Rafal Kolanski and Gernot Heiser. "Comprehensive Formal Verification of an OS Microkernel." <em>ACM Transactions on Computer Systems</em> 32(1), February 2014. DOI: <a href="https://doi.org/10.1145/2560537">10.1145/2560537</a>. PDF: <a href="https://www.sel4.systems/Research/pdfs/comprehensive-formal-verification-os-microkernel.pdf">seL4 Foundation</a>
17. <a id="ref-klein2009"></a>Gerwin Klein, Kevin Elphinstone, Gernot Heiser, June Andronick, David Cock, Philip Derrin, Dhammika Elkaduwe, Kai Engelhardt, Rafal Kolanski, Michael Norrish, Thomas Sewell, Harvey Tuch and Simon Winwood. "seL4: Formal Verification of an OS Kernel." <em>Proceedings of the 22nd ACM Symposium on Operating Systems Principles (SOSP '09)</em>, 2009, pp. 207–220. DOI: <a href="https://doi.org/10.1145/1629575.1629596">10.1145/1629575.1629596</a>. PDF: <a href="https://www.doclsf.de/papers/sosp09.pdf">author copy</a>
18. <a id="ref-hartig1997"></a>Hermann Härtig, Michael Hohmuth, Jochen Liedtke, Sebastian Schönberg and Jean Wolter. "The Performance of µ-Kernel-Based Systems." <em>Proceedings of the 16th ACM Symposium on Operating Systems Principles (SOSP '97)</em>, 1997, pp. 66–77. DOI: <a href="https://doi.org/10.1145/268998.266660">10.1145/268998.266660</a>. PDF: <a href="https://os.inf.tu-dresden.de/papers_ps/sosp97.pdf">os.inf.tu-dresden.de</a>
19. <a id="ref-stoica1995"></a>Ion Stoica and Hussein Abdel-Wahab. <em>Earliest Eligible Virtual Deadline First: A Flexible and Accurate Mechanism for Proportional Share Resource Allocation</em>. Technical Report TR-95-22, Department of Computer Science, Old Dominion University, 1995. PDF: <a href="https://people.eecs.berkeley.edu/~istoica/papers/eevdf-tr-95.pdf">people.eecs.berkeley.edu</a>
20. <a id="ref-zhang2021"></a>Irene Zhang, Amanda Raybuck, Pratyush Patel, Kirk Olynyk, Jacob Nelson, Omar S. Navarro Leija, Ashlie Martinez, Jing Liu, Anna Kornfeld Simpson, Sujay Jayakar, Pedro Henrique Penna, Max Demoulin, Piali Choudhury and Anirudh Badam. "The Demikernel Datapath OS Architecture for Microsecond-scale Datacenter Systems." <em>Proceedings of the 28th ACM Symposium on Operating Systems Principles (SOSP '21)</em>, 2021, pp. 195–211. DOI: <a href="https://doi.org/10.1145/3477132.3483569">10.1145/3477132.3483569</a>. PDF: <a href="https://irenezhang.net/papers/demikernel-sosp21.pdf">irenezhang.net</a>
21. <a id="ref-lozi2016"></a>Jean-Pierre Lozi, Baptiste Lepers, Justin Funston, Fabien Gaud, Vivien Quéma and Alexandra Fedorova. "The Linux Scheduler: A Decade of Wasted Cores." <em>Proceedings of the Eleventh European Conference on Computer Systems (EuroSys '16)</em>, 2016. DOI: <a href="https://doi.org/10.1145/2901318.2901326">10.1145/2901318.2901326</a>. PDF: <a href="https://people.ece.ubc.ca/sasha/papers/eurosys16-final29.pdf">people.ece.ubc.ca</a>
22. <a id="ref-liedtke1993"></a>Jochen Liedtke. "Improving IPC by Kernel Design." <em>Proceedings of the 14th ACM Symposium on Operating Systems Principles (SOSP '93)</em>, 1993, pp. 175–188. DOI: <a href="https://doi.org/10.1145/168619.168633">10.1145/168619.168633</a>
23. <a id="ref-armstrong2007"></a>Joe Armstrong. "A History of Erlang." <em>Proceedings of the Third ACM SIGPLAN Conference on History of Programming Languages (HOPL III)</em>, 2007. DOI: <a href="https://doi.org/10.1145/1238844.1238850">10.1145/1238844.1238850</a>
24. <a id="ref-shapiro1999"></a>Jonathan S. Shapiro, Jonathan M. Smith and David J. Farber. "EROS: A Fast Capability System." <em>Proceedings of the 17th ACM Symposium on Operating Systems Principles (SOSP '99)</em>, published as <em>Operating Systems Review</em> 33(5), 1999, pp. 170–185. DOI: <a href="https://doi.org/10.1145/319151.319163">10.1145/319151.319163</a>. PDF: <a href="https://sites.cs.ucsb.edu/~chris/teaching/cs290/doc/eros-sosp99.pdf">sites.cs.ucsb.edu</a>
25. <a id="ref-fried2020"></a>Joshua Fried, Zhenyuan Ruan, Amy Ousterhout and Adam Belay. "Caladan: Mitigating Interference at Microsecond Timescales." <em>14th USENIX Symposium on Operating Systems Design and Implementation (OSDI '20)</em>, 2020. URL: <a href="https://www.usenix.org/conference/osdi20/presentation/fried">usenix.org</a>
26. <a id="ref-ousterhout2013"></a>Kay Ousterhout, Patrick Wendell, Matei Zaharia and Ion Stoica. "Sparrow: Distributed, Low Latency Scheduling." <em>Proceedings of the 24th ACM Symposium on Operating Systems Principles (SOSP '13)</em>, 2013, pp. 69–84. DOI: <a href="https://doi.org/10.1145/2517349.2522716">10.1145/2517349.2522716</a>. PDF: <a href="https://people.eecs.berkeley.edu/~matei/papers/2013/sosp_sparrow.pdf">people.eecs.berkeley.edu</a>
27. <a id="ref-kn612"></a>Ingo Molnar. "Scheduler changes for v6.12." Linux kernel mailing list, 19 September 2024. URL: <a href="https://lkml.iu.edu/2409.2/03239.html">LKML archive</a>
28. <a id="ref-kn66"></a>Peter Zijlstra. "sched/fair: Implement an EEVDF-like scheduling policy." Linux kernel commit <code>147f3efaa241</code>, merged for Linux 6.6. URL: <a href="https://github.com/torvalds/linux/commit/147f3efaa241">upstream Linux repository</a>
29. <a id="ref-kaffes2019"></a>Kostis Kaffes, Timothy Chong, Jack Tigar Humphries, Adam Belay, David Mazières and Christos Kozyrakis. "Shinjuku: Preemptive Scheduling for µsecond-scale Tail Latency." <em>16th USENIX Symposium on Networked Systems Design and Implementation (NSDI '19)</em>, 2019. URL: <a href="https://www.usenix.org/conference/nsdi19/presentation/kaffes">usenix.org</a>
30. <a id="ref-nelson2017"></a>Luke Nelson, Helgi Sigurbjarnarson, Kaiyuan Zhang, Dylan Johnson, James Bornholt, Emina Torlak and Xi Wang. "Hyperkernel: Push-Button Verification of an OS Kernel." <em>Proceedings of the 26th ACM Symposium on Operating Systems Principles (SOSP '17)</em>, 2017, pp. 252–269. DOI: <a href="https://doi.org/10.1145/3132747.3132748">10.1145/3132747.3132748</a>. PDF: <a href="https://unsat.cs.washington.edu/papers/nelson-hyperkernel.pdf">unsat.cs.washington.edu</a>
31. <a id="ref-kaashoek1997"></a>M. Frans Kaashoek, Dawson R. Engler, Gregory R. Ganger, Héctor M. Briceño, Russell Hunt, David Mazières, Thomas Pinckney, Robert Grimm, John Jannotti and Kenneth Mackenzie. "Application Performance and Flexibility on Exokernel Systems." <em>Proceedings of the 16th ACM Symposium on Operating Systems Principles (SOSP '97)</em>, 1997, pp. 52–65. DOI: <a href="https://doi.org/10.1145/268998.266644">10.1145/268998.266644</a>. PDF: <a href="https://users.ece.cmu.edu/~ganger/papers/exo-sosp97/exo-sosp97.pdf">users.ece.cmu.edu</a>
32. <a id="ref-herlihy1993"></a>Maurice Herlihy and J. Eliot B. Moss. "Transactional Memory: Architectural Support for Lock-Free Data Structures." <em>Proceedings of the 20th Annual International Symposium on Computer Architecture (ISCA '93)</em>, 1993, pp. 289–300. DOI: <a href="https://doi.org/10.1145/165123.165164">10.1145/165123.165164</a>
33. <a id="ref-mitzenmacher2001"></a>Michael Mitzenmacher. "The Power of Two Choices in Randomized Load Balancing." <em>IEEE Transactions on Parallel and Distributed Systems</em> 12(10), October 2001, pp. 1094–1104. DOI: <a href="https://doi.org/10.1109/71.963420">10.1109/71.963420</a>. PDF: <a href="https://www.eecs.harvard.edu/~michaelm/postscripts/tpds2001.pdf">eecs.harvard.edu</a>
34. <a id="ref-msrc2019"></a>MSRC Team. "A Proactive Approach to More Secure Code." Microsoft Security Response Center blog, 16 July 2019. URL: <a href="https://www.microsoft.com/en-us/msrc/blog/2019/07/a-proactive-approach-to-more-secure-code">microsoft.com</a>
35. <a id="ref-mckenney2013"></a>Paul E. McKenney, Silas Boyd-Wickizer and Jonathan Walpole. "RCU Usage in the Linux Kernel: One Decade Later." Technical report, 2013. PDF: <a href="http://www.rdrop.com/~paulmck/techreports/RCUUsage.2013.02.24a.pdf">rdrop.com</a>
36. <a id="ref-watson2021"></a>Robert N. M. Watson, Ben Laurie and Alex Richardson. <em>Assessing the Viability of an Open-Source CHERI Desktop Software Ecosystem</em>. Public final report, version 1, Capabilities Limited, 17 September 2021. PDF: <a href="https://www.cl.cam.ac.uk/research/security/ctsrd/pdfs/20210917-capltd-cheri-desktop-report-version1-FINAL.pdf">cl.cam.ac.uk</a>
37. <a id="ref-watson2010"></a>Robert N. M. Watson, Jonathan Anderson, Ben Laurie and Kris Kennaway. "Capsicum: Practical Capabilities for UNIX." <em>19th USENIX Security Symposium</em>, 2010. URL: <a href="https://www.usenix.org/conference/usenixsecurity10/capsicum-practical-capabilities-unix">usenix.org</a>. PDF: <a href="https://www.usenix.org/legacy/events/sec10/tech/full_papers/Watson.pdf">usenix.org</a>
38. <a id="ref-watson2015"></a>Robert N. M. Watson, Jonathan Woodruff, Peter G. Neumann, Simon W. Moore, Jonathan Anderson, David Chisnall, Nirav Dave, Brooks Davis, Khilan Gudka, Ben Laurie, Steven J. Murdoch, Robert Norton, Michael Roe, Stacey Son and Munraj Vadera. "CHERI: A Hybrid Capability-System Architecture for Scalable Software Compartmentalization." <em>2015 IEEE Symposium on Security and Privacy</em>, 2015, pp. 20–37. DOI: <a href="https://doi.org/10.1109/SP.2015.9">10.1109/SP.2015.9</a>. PDF: <a href="https://www.ieee-security.org/TC/SP2015/papers-archived/6949a020.pdf">ieee-security.org</a>
39. <a id="ref-gu2016"></a>Ronghui Gu, Zhong Shao, Hao Chen, Xiongnan (Newman) Wu, Jieung Kim, Vilhelm Sjöberg and David Costanzo. "CertiKOS: An Extensible Architecture for Building Certified Concurrent OS Kernels." <em>12th USENIX Symposium on Operating Systems Design and Implementation (OSDI '16)</em>, 2016. URL: <a href="https://www.usenix.org/conference/osdi16/technical-sessions/presentation/gu">usenix.org</a>
40. <a id="ref-linux_cfs"></a>The Linux Kernel documentation. "CFS Scheduler." Accessed 14 December 2026. URL: <a href="https://docs.kernel.org/scheduler/sched-design-CFS.html">docs.kernel.org</a>
41. <a id="ref-linux_eevdf"></a>The Linux Kernel documentation. "EEVDF Scheduler." Accessed 14 December 2026. URL: <a href="https://docs.kernel.org/scheduler/sched-eevdf.html">docs.kernel.org</a>
42. <a id="ref-linux_scx"></a>The Linux Kernel documentation. "Extensible Scheduler Class." Accessed 14 December 2026. URL: <a href="https://docs.kernel.org/scheduler/sched-ext.html">docs.kernel.org</a>
43. <a id="ref-chen2025"></a>Xiangdong Chen, Zhaofeng Li, Jerry Zhang, Vikram Narayanan and Anton Burtsev. "Atmosphere: Practical Verified Kernels with Rust and Verus." <em>Proceedings of the 31st ACM Symposium on Operating Systems Principles (SOSP '25)</em>, 2025. DOI: <a href="https://doi.org/10.1145/3731569.3764821">10.1145/3731569.3764821</a>. PDF: <a href="https://mars-research.github.io/doc/2025-sosp-atmo.pdf">mars-research.github.io</a>

[^1]: [Liedtke (1993)](#ref-liedtke1993), abstract; [Heiser and Elphinstone (2016)](#ref-heiser2016), §§1 and 2.1.
[^2]: [Liedtke (1993)](#ref-liedtke1993), abstract.
[^3]: [Heiser and Elphinstone (2016)](#ref-heiser2016), Table I.
[^4]: [Heiser and Elphinstone (2016)](#ref-heiser2016), Table I.
[^5]: [Härtig et al. (1997)](#ref-hartig1997), abstract.
[^6]: [Heiser and Elphinstone (2016)](#ref-heiser2016), §1 and footnote 2.
[^7]: [Heiser and Elphinstone (2016)](#ref-heiser2016), §1.
[^8]: [Klein et al. (2009)](#ref-klein2009), abstract and §5.2.
[^9]: [Klein et al. (2009)](#ref-klein2009), §5.2.
[^10]: [Klein et al. (2014)](#ref-klein2014), §1.
[^11]: [Klein et al. (2009)](#ref-klein2009), §5.1; [Klein et al. (2014)](#ref-klein2014), §7.1.
[^12]: [Gu et al. (2016)](#ref-gu2016), abstract and §1.
[^13]: [Nelson et al. (2017)](#ref-nelson2017), abstract and §1.
[^14]: [Nelson et al. (2017)](#ref-nelson2017), §4.1, "Explicit resource management".
[^15]: [Lattuada et al. (2024)](#ref-lattuada2024), §3.2.
[^16]: [Hawblitzel et al. (2015)](#ref-hawblitzel2015), abstract.
[^17]: [Hawblitzel et al. (2015)](#ref-hawblitzel2015), §6–7.
[^18]: [Lattuada et al. (2024)](#ref-lattuada2024), §1.
[^19]: [Chen et al. (2025)](#ref-chen2025), abstract and §§1, 6.3.
[^20]: [Engler, Kaashoek and O'Toole (1995)](#ref-engler1995), abstract.
[^21]: [Kaashoek et al. (1997)](#ref-kaashoek1997), abstract and §7.3.
[^22]: [Madhavapeddy et al. (2013)](#ref-madhavapeddy2013), abstract and §4.2.
[^23]: [Zhang et al. (2021)](#ref-zhang2021), §1.
[^24]: [Zhang et al. (2021)](#ref-zhang2021), §6.
[^25]: [Zhang et al. (2021)](#ref-zhang2021), evaluation section.
[^26]: [Bomberger et al. (1992)](#ref-bomberger1992), abstract and §1.
[^27]: [Shapiro, Smith and Farber (1999)](#ref-shapiro1999), abstract.
[^28]: [Heiser and Elphinstone (2016)](#ref-heiser2016), §1.
[^29]: [Fuchsia documentation, "Zircon Handles"](#ref-fuchsia_handles), "Handles".
[^30]: [Watson et al. (2010)](#ref-watson2010), §1.
[^31]: [Watson et al. (2010)](#ref-watson2010), §2.
[^32]: [Watson et al. (2015)](#ref-watson2015), abstract.
[^33]: [MSRC (2019)](#ref-msrc2019), Figure 1.
[^34]: [Arm, Morello Program page](#ref-arm_morello), "Arm Morello Program".
[^35]: [Watson, Laurie and Richardson (2021)](#ref-watson2021), abstract.
[^36]: [Hewitt, Bishop and Steiger (1973)](#ref-hewitt1973), abstract.
[^37]: [Hoare (1978)](#ref-hoare1978), abstract.
[^38]: [Armstrong (2007)](#ref-armstrong2007), pp. 6-12 to 6-13.
[^39]: [Hunt and Larus (2007)](#ref-hunt2007), §3.
[^40]: [Hunt and Larus (2007)](#ref-hunt2007), Table 1 and §4.2.
[^41]: [Baumann et al. (2009)](#ref-baumann2009), abstract and §3.
[^42]: [Baumann et al. (2009)](#ref-baumann2009), §3.2 and §5.1.
[^43]: [McKenney, Boyd-Wickizer and Walpole (2013)](#ref-mckenney2013), §1 and Figure 1.
[^44]: [Herlihy and Moss (1993)](#ref-herlihy1993), abstract.
[^45]: [Waldspurger and Weihl (1994)](#ref-waldspurger1994), §2.
[^46]: [Waldspurger and Weihl (1994)](#ref-waldspurger1994), §2.
[^47]: [Waldspurger and Weihl (1994)](#ref-waldspurger1994), §3.3 and §5.5, Figure 9.
[^48]: [Waldspurger and Weihl (1994)](#ref-waldspurger1994), §5.1.
[^49]: [Waldspurger and Weihl (1994)](#ref-waldspurger1994), §5.6.
[^50]: [Waldspurger and Weihl (1995)](#ref-waldspurger1995), §2.
[^51]: [Stoica and Abdel-Wahab (1995)](#ref-stoica1995), title page.
[^52]: [Linux kernel documentation, "CFS Scheduler"](#ref-linux_cfs), §1.
[^53]: [Zijlstra's upstream fair-scheduler commit](#ref-kn66).
[^54]: [Linux kernel documentation, "EEVDF Scheduler"](#ref-linux_eevdf), overview.
[^55]: [Linux v6.12 scheduler merge notes](#ref-kn612), EEVDF changes.
[^56]: [Heo's sched_ext pull request for v6.12](https://lkml.iu.edu/2409.1/07472.html); [Linux v6.12 documentation](https://docs.kernel.org/6.12/scheduler/sched-ext.html).
[^57]: [Linux kernel documentation, "Extensible Scheduler Class"](#ref-linux_scx), overview.
[^58]: [Lozi et al. (2016)](#ref-lozi2016), abstract.
[^59]: [Mitzenmacher (2001)](#ref-mitzenmacher2001), abstract and §2.4.
[^60]: [Ousterhout et al. (2013)](#ref-ousterhout2013), abstract and §1.
[^61]: [Kaffes et al. (2019)](#ref-kaffes2019), §4.4 and Figure 8a.
[^62]: [Ousterhout et al. (2019)](#ref-ousterhout2019), abstract.
[^63]: [Fried et al. (2020)](#ref-fried2020), abstract and §7.1, Figure 5.
[^64]: [Liedtke (1993)](#ref-liedtke1993), abstract; [Heiser and Elphinstone (2016)](#ref-heiser2016), Table I.
[^65]: [Klein et al. (2009)](#ref-klein2009), §5.2.
[^66]: [Chen et al. (2025)](#ref-chen2025), abstract.
[^67]: [Nelson et al. (2017)](#ref-nelson2017), §1.
[^68]: [Hawblitzel et al. (2015)](#ref-hawblitzel2015), §3.
[^69]: [Klein et al. (2009)](#ref-klein2009), §3.
[^70]: [Kaashoek et al. (1997)](#ref-kaashoek1997), abstract.
[^71]: [Madhavapeddy et al. (2013)](#ref-madhavapeddy2013), §4.2.
[^72]: [Linux kernel documentation, "Extensible Scheduler Class"](#ref-linux_scx), overview.
[^73]: [Shapiro, Smith and Farber (1999)](#ref-shapiro1999), abstract.
[^74]: [Watson et al. (2010)](#ref-watson2010), §1.
[^75]: [Watson, Laurie and Richardson (2021)](#ref-watson2021), abstract.
[^76]: [McKenney, Boyd-Wickizer and Walpole (2013)](#ref-mckenney2013), §1.
[^77]: [Hunt and Larus (2007)](#ref-hunt2007), Table 1.
[^78]: [Baumann et al. (2009)](#ref-baumann2009), abstract.
[^79]: [Waldspurger and Weihl (1994)](#ref-waldspurger1994), §2.
[^80]: [Mitzenmacher (2001)](#ref-mitzenmacher2001), abstract.
[^81]: [Klein et al. (2009)](#ref-klein2009), §5.1; [Klein et al. (2014)](#ref-klein2014), §7.1.
[^82]: [Nelson et al. (2017)](#ref-nelson2017), §1.
[^83]: [Watson, Laurie and Richardson (2021)](#ref-watson2021), abstract.
