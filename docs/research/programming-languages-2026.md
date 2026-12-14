---
sidebar_position: 2
title: "Programming languages: what the research record says"
sidebar_label: Programming languages (Dec 2026)
slug: /research/programming-languages-2026
date: 2026-12-15
description: A cited survey of functional language implementation, language capabilities, safety and effect tracking, zero-overhead techniques, actors and parallelism, and transactional memory, with the measured results behind each.
---

# Programming languages: what the research record says

*15 December 2026 · Jasen Qin*

Programming language research has a habit of producing ideas that look expensive on paper and then turn out to be cheap once someone builds them properly. Lazy evaluation, garbage-collected immutable data, strong type systems, actors and transactions all had that reputation at some point. This report goes through six threads and asks the same questions of each: what did people build, what did they measure, and what did it cost?

It is a companion to the [operating systems report](./operating-systems-2026.md), and several threads cross over: actors, capabilities and transactional memory appear in both. I am writing it as background for [FP-RISC](../projects/fprisc.md), [Infera](../projects/infera.md) and [QOS](../projects/qos.md), so the emphasis is on lessons a small language-and-runtime project can use. The threads are:

1. Implementing and using functional languages
2. Capabilities in programming languages
3. Making programs safe and tracking effects, from types to model checking
4. Getting functional features down to low or zero overhead
5. Actors and parallelism
6. Transactional memory

**A note on method.** The figures below come from the cited papers, technical reports, official documentation and first-party engineering write-ups. I give the benchmark, hardware or codebase where it changes how to read a number. Industry reports are self-reported and usually describe one system at one company, so I treat them as experience rather than as controlled results. Where I couldn't trace a well-known claim to a primary source, I left it out.

## 1. Implementing and using functional languages

### Abstract machines and calling conventions

Most of the hard engineering in a functional language goes into two places: how functions are called, and how memory is managed.

**GHC and the STG machine.** Peyton Jones's Spineless Tagless G-machine is an abstract machine for non-strict, higher-order languages. It comes with its own small language (STG), which has both a denotational meaning and an operational semantics, and a mapping from that language onto stock hardware[^1]. It is still the basis of GHC's back end, and it shows a pattern that recurs throughout this report: pick an intermediate language whose semantics make the expensive operations explicit, then optimise those.

Calling conventions are a good example. A curried language has to handle a function applied to more or fewer arguments than it expects. Marlow and Peyton Jones compared the two classic strategies, push/enter and eval/apply. In their measurements of Haskell programs, around 20% of calls were to unknown functions, and around 40% of those (8% of all calls) passed more than one argument. They concluded that eval/apply was the better choice and switched GHC to it[^2].

**CPS, ANF and join points.** Compilers for higher-order languages have long used continuation-passing style (CPS) as an intermediate form, because it makes control flow explicit. Flanagan, Sabry, Duba and Felleisen argued that a compiler could get the same benefits from a direct-style form, now called A-normal form (ANF), without the size blow-up and special-casing of continuations that CPS brings[^3]. Maurer, Downen, Ariola and Peyton Jones later showed what direct style was missing: *join points*, local functions that are always tail-called and can be compiled as jumps. Adding them to GHC's Core changed allocation only slightly on average (geometric means of −0.2% and −0.4% on their two benchmark tables), but removed step changes in performance that otherwise depended on fragile program shapes[^4].

### Retrofitting a runtime: OCaml

OCaml spent two decades as a single-core runtime, and its retrofit is the best-documented recent case of changing a functional runtime under a large user base. The parallel runtime was designed so that sequential programs would not get slower and would keep their low GC pause times. On the authors' sequential benchmark suite, ConcMinor and ParMinor were 4.9% and 3.5% slower than stock OCaml on geometric mean and used 54% and 61% less peak memory. In `menhir.ocamly`, the worst case for pauses, the maximum was 1,125 ms on stock OCaml, 635 ms on ConcMinor and 689 ms on ParMinor. The stock OCaml 4.10 best-fit allocator matched the multicore variants' peak heap size on that example, so that memory saving was not unique to the multicore runtime[^5].

Effect handlers followed. The effects-enabled prototype was about 1% slower than the stock baseline on the geometric mean of a macrobenchmark suite that did not use effect handlers, and remained compatible with tools that inspect the stack[^6]. That measures the cost of supporting handlers for existing programs, not the cost of using them. Both papers matter less for their exact numbers than for the order of priorities: keep the existing performance profile first, then add capability.

### What industry reports say

The industrial record is thinner than advocates suggest, but it is real.

- **Jane Street** reported in 2008 that it used OCaml as its primary development language, with over twenty OCaml programmers and hundreds of thousands of lines of code, used for trading systems, research and systems work[^7]. The paper also notes that in all that code there were only a handful of uses of OCaml's object system[^8], which is a useful data point about which features a large team actually reaches for.
- **Facebook's Sigma**, its anti-abuse rule engine, was rewritten from an in-house language (FXL) into Haskell. Facebook reported that it served more than one million requests per second, ran as much as three times faster than FXL for certain requests, and improved overall throughput by 20% to 30% on a typical workload mix[^9].
- The **Haxl** library behind Sigma batches and overlaps data fetches automatically. In a sample of 10,000 requests of one common type, turning off automatic concurrency and batching, while leaving caching on, raised median request time by 51%. One request that needed 2,793 fetches went from 220 ms to 1.3 s[^10].
- **WhatsApp**, running on Erlang, described taking a chat server from about 200,000 simultaneous connections to 1 million after a first round of fixes, then 2 million, and then a peak of 2.8 million connections on one server[^11]. The slides describe repeatedly finding and fixing bottlenecks with OS-level and BEAM lock-counting tools, not changing the programming model. The [OS report](./operating-systems-2026.md#actors-and-csp) covers Erlang's origins at Ericsson.

Two things recur. First, the language was rarely the bottleneck; the runtime and its interaction with the OS were. Second, the most cited wins (Haxl's batching, Sigma's speed-up) came from the language making a whole-program property cheap to express, not from raw code generation.

### Monads, briefly

Peyton Jones and Wadler's monadic I/O is the approach that let a lazy, pure language do input and output without extending the type system, and it extends to in-place array updates[^12]. It is worth naming because nearly everything in section 3 can be read as a more precise version of the same idea: describe what a computation may do in its type.

## 2. Capabilities in programming languages

The [OS report's capabilities section](./operating-systems-2026.md#4-capabilities) follows capabilities in kernels and hardware. In languages the idea is the *object-capability* model: an object reference is the authority to use it, there is no ambient authority, and you can only get a reference by being created with it, being passed it, or creating the object yourself.

**E** is the reference design. Miller's thesis develops the object-capability paradigm and the principle of least authority at several granularities, and documents systems built in E such as CapDesk, Polaris and the DarpaBrowser[^13].

Later work applied the same discipline to existing languages:

- **Joe-E** is a subset of Java designed so that security properties can be checked during a security review[^14].
- **Caja** translated untrusted JavaScript into JavaScript with no free variables. Everything that was originally global became a property of an object supplied by the container, so the host could omit, tame or wrap any API[^15].
- **Hardened JavaScript** (the successor line, including SES) has three mechanisms: lockdown, compartments and *harden*, which freezes an object and the graph reachable through its properties and prototypes. That prevents recipients from tampering with the exposed interface; methods can still act on hidden mutable state[^16].
- **Newspeak** has no static state and no global namespace; modules are top-level classes and all names are late bound[^17].
- **Wyvern** built a capability-based module system for authority control, applying least authority to modules[^18].
- **Austral** presents capability-based security as a defence against supply-chain attacks: code has to be passed a capability explicitly to touch the filesystem, the network or another privileged resource[^19].

**Pony** pushes the idea into the type system and the runtime. Its *reference capabilities* (iso, trn, ref, val, box and tag) say what an alias may do with an object and which references can be sent between actors. Only some may be sent in messages; ref, trn and box may not, and an iso reference can only be aliased as tag. These constraints make Pony programs data-race free at compile time[^20]. The earlier deny-capabilities paper frames this as a way to share memory between actors without copying while keeping static race freedom, which uniqueness and immutability alone had not delivered with enough flexibility[^21].

The payoff shows up in Orca, Pony's garbage collector. Because the types rule out races, Orca avoids read and write barriers, and the collector can inspect objects without synchronisation, using actor messages to coordinate between actors. The authors compared it against commercial collectors for Erlang and Java, on machines with up to 64 cores[^22]. It is one of the clearest cases of a type system paying for itself in the runtime.

The common lesson across these systems is that capabilities stay usable only when the language's default is to have nothing. Retrofitting (Joe-E, Caja, SES) works by removing the ambient authority a language already has, and most of the work goes into taming the existing standard library.

## 3. Making programs safe and tracking effects

Safety techniques form a spectrum, from lightweight types that every programmer writes to full proofs that take person-years. This section walks along it, then puts the costs side by side.

### Type-and-effect systems

Lucassen and Gifford's polymorphic effect systems added *effects* (what side effects an expression may have) and *regions* (which part of the store they touch) alongside types, with polymorphism over all three, and used them to find which expressions could safely run in parallel[^23]. Modern descendants include **Koka**, a functional language with effect types and handlers[^24], and Plotkin and Pretnar's handlers for algebraic effects[^25], which underlie the OCaml work above.

A newer line treats effects as capabilities. In **Effekt**, an effect type says which capabilities a computation needs from its context rather than which side effects it might perform. The authors acknowledge this makes reasoning about purity harder but argue it greatly simplifies effect polymorphism[^26]. Scala 3's experimental *capture checking* tracks which capabilities a value captures in its type[^27]. This is where the capability line from section 2 and the effect line meet.

### Linear, affine and uniqueness types

**Clean** used uniqueness typing to allow destructive updates of values that the type system can prove have a single reference[^28]. **Linear Haskell** added linear types to GHC with backwards compatibility and code reuse as its two design constraints, so linear and ordinary code can share functions[^29].

**Rust** is the best-known industrial use of ownership and borrowing, and RustBelt gave a machine-checked semantic soundness proof for a realistic subset of Rust and some of its unsafe standard library[^30]. The headline outcome comes from Android: as more new code was written in memory-safe languages, the share of Android vulnerabilities caused by memory-safety issues fell from 76% in 2019 to 24% in 2024[^31].

### Regions

**The MLKit** inferred regions for Standard ML so that memory could be freed without a garbage collector. Its retrospective is candid. Early results were good for small, stack-like algorithms and poor where lifetimes were not nested or higher-order functions were heavy. After a series of optimisations (multiplicity inference, stack-allocating finite regions), the test programs ran anywhere from 10 times faster to four times slower than SML/NJ[^32].

**Cyclone** brought regions and other checks to C. Porting 18,627 lines of benchmark code required changing 8% of the lines. I/O-bound programs ran with near-zero overhead, but the worst compute-bound benchmark (grobner) was almost three times slower than C, and pathological pointer-arithmetic cases reached a factor of six. The port also found array-bounds violations in three of the benchmarks[^33].

### Refinement and dependent types

**LiquidHaskell** adds refinement types, decided by an SMT solver, to Haskell. Its authors checked 56 modules from real libraries, totalling 11,512 lines of code, with 1,975 lines of specifications, 156 additional lines of annotations and 242 lines of qualifiers. Checking took 1,336 seconds in total. A default size heuristic proved termination without explicit metrics for 67% of the recursive functions studied[^34].

**F\*** shows what refinement types can do for systems code. HACL\*, a verified cryptographic library written in F\* and compiled to C, ran as fast as the fastest pure-C implementations in OpenSSL and libsodium, and between 1.1 and 5.7 times slower than hand-optimised assembly. Its primitives were being integrated into Mozilla's NSS[^35].

Dependent types go further, letting types depend on values:

- **Agda** is a dependently typed language based on Martin-Löf type theory, also used as a proof assistant[^36].
- **Idris** aims to be a general-purpose dependently typed programming language rather than a proof assistant first[^37].
- **Lean 4** reimplements the Lean theorem prover in Lean itself, as both an extensible prover and an efficient programming language that compiles to C[^38].
- **ATS** combines practical programming with *theorem-proving*, interleaving programs and proofs in one syntax[^39].
- **Rocq** (formerly the Coq Proof Assistant)[^40] is the prover behind CompCert.

CompCert is the strongest single data point for proof-based assurance in a compiler. Its proof was 42,000 lines of Coq and about three person-years of work. Of those lines, 14% defined the compilation algorithms, 10% specified language semantics, and 76% were the correctness proof[^41]. When Yang, Chen, Eide and Regehr ran Csmith against mainstream C compilers, they reported more than 325 previously unknown bugs. In CompCert they found bugs only in its unverified parts; the verified middle end produced no wrong code[^42]. The [OS report](./operating-systems-2026.md#2-formal-verification) gives the matching numbers for seL4.

### Model checking

Model checking asks whether a model's reachable behaviours satisfy a property. It can explore states explicitly or reason about them symbolically. An exhaustive check can establish the property for the model; a bounded check establishes it only within the chosen bounds. Neither result automatically applies to an implementation the model abstracts away.

- **SPIN** checks models of distributed software, focusing on process interactions, and has been used to find design errors in applications ranging from high-level descriptions of distributed algorithms to detailed code for controlling telephone exchanges[^43].
- **Alloy** rests on the *small scope hypothesis*: most bugs can be shown with small counterexamples, so exhaustively checking small scopes finds them[^44].
- **TLA+ at Amazon** is the best-known industrial report. By 2014 AWS had used TLA+ on 10 large systems, with seven teams using it. Engineers from entry level to principal learned it from scratch in two to three weeks. A 939-line TLA+ model of DynamoDB's replication found three bugs, some needing traces of 35 steps, and a 102-line PlusCal model of EBS volume management found three more[^45].
- **CBMC at AWS** applies bounded model checking to C code in the normal development workflow. One full-time verification engineer and two interns specified and verified 171 entry points across 9 modules of the AWS C Common library in 24 weeks, finding and fixing 83 issues[^46].

### Session types and gradual typing

**Session types**, introduced by Honda, Vasconcelos and Kubo, type a communication channel by the protocol it follows, so a well-typed program cannot get out of step with its partner[^47]. They are the type-level counterpart of the actor and channel models in section 5.

**Gradual typing** lets typed and untyped code mix, and its performance record is the most sobering in this section. Takikawa and colleagues measured every typed/untyped configuration of a set of Typed Racket programs and found overheads high enough to ask whether sound gradual typing was dead[^48]. The follow-up journal paper reports worst cases of 235×, 27× and 300× on Racket 6.4 for three benchmarks, caused by values repeatedly crossing typed/untyped boundaries[^49]. The picture is not settled: Pycket, a tracing JIT for Racket, eliminated more than 90% of that overhead on typical benchmarks[^50].

On the benefit side, Gao, Bird and Barr took public bugs from JavaScript projects and checked whether Flow or TypeScript annotations would have caught them. Both detected 15% on average[^51].

### The costs side by side

| Technique | Example | Effort or burden | What it bought | Source |
| --- | --- | --- | --- | --- |
| Static types on dynamic code | Flow, TypeScript | annotations | 15% of public bugs detectable | Gao et al. |
| Memory-safe language for new code | Android | language shift for new code | memory-safety share of vulnerabilities from 76% to 24% | Google |
| Regions in C | Cyclone | 8% of lines changed | bounds bugs found in 3 programs; up to about 3× slower | Jim et al. |
| Refinement types | LiquidHaskell | 1,975 spec lines for 11,512 code lines | library properties checked; 67% of termination automatic | Vazou et al. |
| Verified crypto | HACL\* (F\*) | full proofs | C as fast as OpenSSL's pure C | Zinzindohoué et al. |
| Bounded model checking | CBMC at AWS | 1 engineer and 2 interns, 24 weeks | 171 entry points verified, 83 issues fixed | Chong et al. |
| Model checking designs | TLA+ at AWS | 2–3 weeks to learn | subtle design bugs, some at 35 steps | Newcombe et al. |
| Proof of a compiler | CompCert (Coq) | 42,000 lines, about 3 person-years | no wrong-code bugs found in verified parts | Leroy; Yang et al. |

The rows measure different kinds of work, on different systems, against different guarantees. Learning a notation in weeks, annotating a library, and proving a compiler are not points on one cost curve. The useful comparison is what each technique can rule out and what it leaves unchecked.

## 4. Low or zero overhead

Functional code allocates closures, thunks, boxed numbers and intermediate data structures. The techniques below are how compilers remove that cost.

### Fusion and deforestation

**Short-cut deforestation** rewrites list producers and consumers written with *build* and *foldr* so that the intermediate list is never built. On the queens program, the original ran in 24.4 seconds and allocated 179 MB of heap; the transformed version ran in 8.8 seconds and allocated 36 MB[^52]. **Stream fusion** extended the idea to more list functions. Compared with GHC's existing build/foldr system on nofib, it gave a 3% average improvement and a 4.4% average decrease in allocation, with six programs more than 15% faster[^53]. The modest averages reflect that build/foldr had already taken most of the easy wins.

### Inlining, specialisation and unboxing

Inlining is the optimisation that enables most others. In the GHC inliner paper's experiment with different inlining settings, the default settings achieved a 30% speed-up, even though library code was not recompiled for each setting[^54]. Peyton Jones and Launchbury made **unboxed values** first-class in a non-strict language, so the compiler could pass raw machine numbers instead of pointers to heap cells[^55].

**Dictionaries versus monomorphisation.** Haskell implementations pass type-class dictionaries at run time. Mark Jones showed that specialising overloaded functions at compile time removes that cost entirely. For all the examples he tried, specialisation actually made compiled programs smaller. He also noted that adding a type signature to small, overloading-heavy benchmarks could give a ten-fold speed-up under dictionary passing, while warning that real programs gain much less[^56].

**MLton** takes this to its conclusion: a whole-program Standard ML compiler that defunctorises, monomorphises and then defunctionalises the program before optimising a first-order SSA form[^57]. Defunctionalisation, which goes back to Reynolds's work on definitional interpreters[^58], replaces closures with data constructors and a dispatch function. MLton's flow-directed closure conversion uses a control-flow analysis to pick representations, and the authors report code that is often significantly faster than SML/NJ[^59]. Weeks lists the drawbacks plainly: compile time, compiler memory use and executable size[^60].

### Reference counting with reuse: Perceus and FBIP

Functional languages traditionally use tracing GC, but two recent systems revived reference counting by exploiting purity. **Lean 4's** compiler uses reference counts to reuse memory in place when a value is uniquely referenced, plus borrowed references to skip count updates. On `const_fold`, the benchmarked Lean implementation ran about 5× as fast as OCaml. The paper measures Lean's object-deletion time without the inlined reference-count updates, so it is not directly comparable with OCaml's reported GC time[^61].

**Perceus**, in Koka, emits precise reference-counting instructions and combines them with reuse and specialisation. Its garbage-freedom result applies to cycle-free programs; reference cycles need separate treatment[^62]. On a red-black tree insertion benchmark, purely functional Koka came within 10% of the in-place C++ `std::map`[^63]. The follow-up *fully in-place* (FIP) work uses `fip` to check that a function admits an implementation without allocation or deallocation and with constant stack space when its owned inputs are unshared. The Koka implementation checks uniqueness at run time and can allocate instead when inputs are shared[^64].

### Escape analysis and tail calls

**Escape analysis** proves that an object does not outlive its creating method or thread, so it can live on the stack or skip locking. In Choi and colleagues' Java implementation, a median of 19% of objects were stack-allocatable, a median of 51% of lock operations were removed, and execution time fell by a median of 7% (2% to 23%) across ten benchmarks[^65].

**Tail calls** matter more in functional languages than elsewhere because loops are written as recursion. Clinger formalised *proper* tail recursion as a space-efficiency property, which is what lets portable code rely on continuation-passing style and similar idioms[^66].

The overall pattern is that removing overhead usually needs a whole-program or whole-function view (fusion, specialisation, MLton) or a precise ownership fact (uniqueness, escape). Both are cheaper to get in a language designed for them than to infer afterwards.

## 5. Actors and parallelism

### Actors in practice

The [OS report](./operating-systems-2026.md#5-concurrency-models) covers the actor model's origins and Erlang. Four later systems show how differently the idea can be implemented:

- **Pony** uses reference capabilities so actors can share immutable or transferred data without copying, and Orca collects each actor's heap independently (section 2). The Orca paper notes that in a purely functional actor language such as Erlang, a collector like this would be trivial, because an implementation can simply copy all exchanged data[^67]. Pony's capabilities exist to avoid that copy.
- **Orleans** introduced *virtual actors*, which always exist logically and are activated in memory on demand. Its directory cache used about 80 bytes per entry for a single-activation actor, and the authors saw typical hit rates well over 90% in their production services. Their examples include Halo 4's presence service on Windows Azure[^68].
- **Akka** provides a typed actor API for Scala and Java[^69].
- **Swift** made actors a language feature that protects mutable state with static data-race checking. Its design chose *reentrant* actors: when an actor-isolated function suspends, other work can run on the actor, which removes a source of deadlocks at the cost of interleaving[^70].

### Data parallelism

Data parallelism is often the easier way to use many cores, and functional languages have a strong record here.

- **NESL** introduced nested data parallelism in a strongly typed applicative language[^71].
- **Data Parallel Haskell** brought it into GHC through *vectorisation*, which turns nested parallelism into flat parallelism, extending NESL's approach to first-class functions[^72].
- **Futhark** compiles a purely functional array language to GPUs. On 16 benchmarks its speed-ups against reference implementations ranged from about 0.6× to 16×, with a geometric mean of 1.81× over the 12 benchmarks that came with hand-written CUDA or OpenCL[^73].
- **Rayon** gives Rust parallel iterators built on a single *join* primitive, and promises that using its APIs cannot introduce data races[^74].

Underneath most of these sits **work stealing**. Cilk-5's "work-first" principle kept the cost of spawning a parallel task between 2 and 6 times the cost of a C function call[^75], low enough that programmers can expose fine-grained parallelism and let the scheduler decide what actually runs in parallel.

### async/await versus green threads

The other big question is how to write code that waits on I/O. Von Behren, Condit and Brewer argued in 2003 that event-based programming was a mistake for high-concurrency servers and that the weaknesses of threads came from particular implementations. They built a user-level thread package that scaled to 100,000 threads[^76]. Java's virtual threads, delivered in JDK 21, follow the same argument: preserve the simple thread-per-request style by making threads cheap enough to have one per request[^77]. Languages that chose async/await instead trade that simplicity for explicit suspension points, which make interleaving visible in the code; Swift's actor reentrancy discussion is a good account of what that interleaving costs.

## 6. Transactional memory

### STM in languages

**Haskell's STM** is the design most people have in mind. Harris, Marlow, Peyton Jones and Herlihy added *retry* (block until something you read changes) and *orElse* (compose alternatives), which made transactions composable in a way locks are not. They used Haskell's type system to give stronger guarantees than conventional TM designs, starting from the problem that a transaction which may be re-run must do nothing irrevocable. In early measurements, a simple STM channel ran within 10% of Concurrent Haskell's MVar-based channel and allocated 50% less heap[^78].

**Clojure's refs** use multiversion concurrency control for snapshot isolation, automatically retry on conflict, and add a *commute* operation for updates that don't need to conflict[^79]. Both languages favour immutable values. Transactions track accesses to transactional references rather than logging writes to the immutable values themselves; how much they track depends on which references the transaction touches.

### Research toy, or not?

The performance debate for STM in unmanaged languages was sharp. Cascaval and colleagues at IBM found overall performance very low: on kmeans, IBM's STM barely reached single-threaded performance at four threads, and on vacation none of the STMs tested got past the overhead of instrumentation even with eight threads[^80]. Dragojević, Felber, Gramoli and Guerraoui answered three years later. With manually instrumented benchmarks and explicit privatisation, their STM outperformed sequential code by up to 29 times on SPARC with 64 threads and up to 9 times on x86 with 16 threads[^81]. The two papers mostly disagree about workload, instrumentation and thread count, not about the facts.

### Hardware transactional memory

Herlihy and Moss proposed transactional memory as hardware support, as the [OS report notes](./operating-systems-2026.md#shared-memory-done-carefully). Intel shipped it as TSX in its fourth-generation Core processors. In one Intel evaluation, TSX averaged a 1.41× speed-up at eight threads on the HPC workloads after tuning transaction granularity. A separate experiment in the same paper measured a 1.31× average improvement in server-side read bandwidth for a user-level TCP/IP stack over the original Pthreads implementation[^82].

The deployment record is less happy:

- Intel's specification update for the Xeon E3-1200 v3 family lists erratum HSW136, "Software Using Intel TSX May Result in Unpredictable System Behavior", with status No Fix[^83].
- A 2018 microcode update disabled the HLE half of TSX on several later processors. Intel's white paper says a 2021 update would disable TSX by default on affected client parts[^84], and Intel's support note says that IPU 2021.2 and later include a microcode update changing TSX behaviour on the affected processors[^85].
- Linux's TSX Asynchronous Abort (TAA) mitigation for CVE-2019-11135 defaults to disabling TSX on vulnerable processors where the CPU and microcode support that control[^86].

TSX had serious deployment setbacks, but it was not the only commercial HTM: IBM shipped hardware transactions in POWER8 and zEnterprise EC12[^86]. Haskell and Clojure offer a different design point: a language-level transaction API that does not require hardware support.

## 7. Synthesis

### Lessons

1. **The runtime is where projects win or lose.** OCaml's multicore retrofit, WhatsApp's connection counts and Orca's barrier-free collector all came from runtime work, and each held the existing performance profile as a constraint.
2. **Make the expensive thing explicit in the IR.** STG, ANF with join points, MLton's first-order SSA and Perceus all start by exposing calls, allocation or ownership in an intermediate language, then optimise that.
3. **Ownership facts pay twice.** Uniqueness, linearity and Pony's capabilities give safety, and the same facts let the runtime reuse memory (Lean 4, Koka) or skip barriers (Orca).
4. **Match the technique to the guarantee.** Types rule out particular classes of errors, model checking looks for violations within the model and its scope, and proofs establish stated properties under explicit assumptions. The costs in this survey are examples, not a ranking.
5. **Boundaries are where overhead hides.** Gradual typing's worst cases, dictionary passing and Haxl's unbatched fetches are all costs paid at a boundary, between typed and untyped code, between modules, or between a program and a remote service.
6. **Transactions depend on what they have to track.** Haskell and Clojure put updates behind explicit transactional references. STM benchmarks still vary with instrumentation and contention, while TSX shows how hardware availability can affect whether a fast path is usable.

### Open questions

- How far can capability-based effect tracking (Effekt, capture checking) go before it costs as much as a full effect system in annotations?
- Can whole-program techniques such as monomorphisation and defunctionalisation coexist with separate compilation and fast rebuilds, given MLton's stated costs in compile time, memory and executable size?
- Can reference counting with reuse match tracing collectors on programs with heavy sharing, not just on the tree-shaped benchmarks where it has been shown to shine?
- Gradual typing's overhead ranges from crippling to small depending on the implementation. Is there a design that is fast without a tracing JIT?

### What this means for FP-RISC, Infera and QOS

**FP-RISC** is an ML-family language whose native back end goes through a typed IR to RV32/RV64, AArch64 and x64. The experimental general-purpose `--arc` pass and automatic-ARC Builtin images were removed. The runtime still tracks the lifetimes of heap messages passed between actors[^87]. The research above suggests three things. First, keep making costs explicit in the typed IR, as STG and MLton do. Second, if automatic reuse is revisited for ordinary values, distinguish the compiler's ownership facts from the runtime uniqueness checks used by Lean and Koka. Third, whole-program monomorphisation is attractive for a compiler that already sees the whole program, but MLton's compile-time and code-size costs should be measured early.

**Infera** has declared or inferred modes and determinism. Tabling defaults on for recursive pure predicates without a verified termination measure, subject to eligibility restrictions. Its load-time rules already reject effectful calls from pure predicates[^88]. Modes describe what must be known at a call and what it binds; determinism describes how many answers it can return. Neither is a description of side effects. A finer-grained effect or capability check could build on the existing purity boundary without turning mode declarations into permissions.

**QOS** currently uses cooperative, unenforced isolation, with no MMU or privilege boundary between programs[^89]. Language-based isolation (Singularity in the OS report, and E, Joe-E and Pony here) only works when the language removes ambient authority and the runtime cannot be bypassed. If QOS ever wants language-enforced isolation, the capability lesson from section 2 applies: start from a default of no authority, and pass devices and memory budgets to programs explicitly as capabilities.

## Notes

[^1]: [Peyton Jones (1992)](#ref-peytonjones1992), abstract.

[^2]: [Marlow and Peyton Jones (2006)](#ref-marlow2006), introduction and measurements.

[^3]: [Flanagan et al. (1993)](#ref-flanagan1993), abstract.

[^4]: [Maurer et al. (2017)](#ref-maurer2017), evaluation tables.

[^5]: [Sivaramakrishnan et al. (2020)](#ref-sivaramakrishnan2020), §6.1 and Figures 9–10.

[^6]: [Sivaramakrishnan et al. (2021)](#ref-sivaramakrishnan2021), abstract and §6.1.

[^7]: [Minsky and Weeks (2008)](#ref-minsky2008), abstract.

[^8]: [Minsky and Weeks (2008)](#ref-minsky2008), discussion of objects.

[^9]: [Marlow (2015)](#ref-marlow2015), blog post.

[^10]: [Marlow et al. (2014)](#ref-marlow2014), abstract and evaluation.

[^11]: [Reed (2012)](#ref-reed2012), "Results" slides.

[^12]: [Peyton Jones and Wadler (1993)](#ref-peytonjones1993), abstract.

[^13]: [Miller (2006)](#ref-miller2006), abstract, contents and acknowledgements.

[^14]: [Mettler, Wagner and Close (2010)](#ref-mettler2010), abstract.

[^15]: [Caja team (2008)](#ref-caja2008), "The Translation".

[^16]: [Hardened JavaScript](#ref-hardenedjs), "Mechanisms".

[^17]: [Bracha et al. (2010)](#ref-bracha2010), introduction.

[^18]: [Melicher et al. (2017)](#ref-melicher2017), abstract.

[^19]: [Austral tutorial](#ref-austral), tutorial.

[^20]: [Clebsch et al. (2017)](#ref-clebsch2017), section on reference capabilities.

[^21]: [Clebsch et al. (2015)](#ref-clebsch2015), abstract.

[^22]: [Clebsch et al. (2017)](#ref-clebsch2017), abstract and evaluation.

[^23]: [Lucassen and Gifford (1988)](#ref-lucassen1988), abstract.

[^24]: [Koka book](#ref-koka), ch. 1.

[^25]: [Plotkin and Pretnar (2009)](#ref-plotkin2009), abstract.

[^26]: [Brachthäuser, Schuster and Ostermann (2020)](#ref-brachthauser2020), abstract.

[^27]: [Scala 3 Reference](#ref-scalacc), introduction.

[^28]: [Barendsen and Smetsers (1996)](#ref-barendsen1996), abstract.

[^29]: [Bernardy et al. (2018)](#ref-bernardy2018), abstract.

[^30]: [Jung et al. (2018)](#ref-jung2018), abstract.

[^31]: [Vander Stoep and Rebert (2024)](#ref-vander2024), introduction.

[^32]: [Tofte et al. (2004)](#ref-tofte2004), history of the ML Kit implementation.

[^33]: [Jim et al. (2002)](#ref-jim2002), evaluation.

[^34]: [Vazou, Seidel and Jhala (2014)](#ref-vazou2014), §4 and Table 1.

[^35]: [Zinzindohoué et al. (2017)](#ref-zinzindohoue2017), abstract.

[^36]: [Agda documentation](#ref-agda), "What is Agda?".

[^37]: [Brady (2013)](#ref-brady2013), abstract.

[^38]: [de Moura and Ullrich (2021)](#ref-demoura2021), abstract and introduction.

[^39]: [Xi, ATS manuscript](#ref-xi-ats), abstract.

[^40]: [Rocq home page](#ref-rocq), home page.

[^41]: [Leroy (2009)](#ref-leroy2009), section on the Coq development.

[^42]: [Yang et al. (2011)](#ref-yang2011), abstract and CompCert results.

[^43]: [Holzmann (1997)](#ref-holzmann1997), abstract.

[^44]: [Jackson (2019)](#ref-jackson2019), "Small scope analysis".

[^45]: [Newcombe et al. (2014)](#ref-newcombe2014), Table 1 and text.

[^46]: [Chong et al. (2020)](#ref-chong2020), abstract and introduction.

[^47]: [Honda, Vasconcelos and Kubo (1998)](#ref-honda1998), abstract.

[^48]: [Takikawa et al. (2016)](#ref-takikawa2016), title and method.

[^49]: [Greenman et al. (2019)](#ref-greenman2019), section on performance pathologies.

[^50]: [Bauman et al. (2017)](#ref-bauman2017), abstract.

[^51]: [Gao, Bird and Barr (2017)](#ref-gao2017), abstract.

[^52]: [Gill, Launchbury and Peyton Jones (1993)](#ref-gill1993), measurements.

[^53]: [Coutts, Leshchinskiy and Stewart (2007)](#ref-coutts2007), results.

[^54]: [Peyton Jones and Marlow (2002)](#ref-peytonjones2002), measurements.

[^55]: [Peyton Jones and Launchbury (1991)](#ref-peytonjones1991), abstract.

[^56]: [Jones (1994)](#ref-jones1994), abstract and introduction.

[^57]: [Weeks (2006)](#ref-weeks2006), "Approach".

[^58]: [Reynolds (1972)](#ref-reynolds1972), abstract.

[^59]: [Cejtin, Jagannathan and Weeks (2000)](#ref-cejtin2000), abstract.

[^60]: [Weeks (2006)](#ref-weeks2006), "Drawbacks".

[^61]: [Ullrich and de Moura (2019)](#ref-ullrich2019), cross-language comparison and Figure 7.

[^62]: [Reinking et al. (2021)](#ref-reinking2021), abstract and §2.7.4.

[^63]: [Reinking et al. (2021)](#ref-reinking2021), introduction.

[^64]: [Lorenzen, Leijen and Swierstra (2023)](#ref-lorenzen2023), §1.4 and the FIP calculus.

[^65]: [Choi et al. (1999)](#ref-choi1999), abstract.

[^66]: [Clinger (1998)](#ref-clinger1998), abstract.

[^67]: [Clebsch et al. (2017)](#ref-clebsch2017), introduction.

[^68]: [Bernstein et al. (2014)](#ref-bernstein2014), §§1, 2.1, 3.2 and 4.1.

[^69]: [Akka documentation](#ref-akka), introduction.

[^70]: [SE-0306](#ref-se0306), "Actor reentrancy".

[^71]: [Blelloch (1992)](#ref-blelloch1992), abstract.

[^72]: [Peyton Jones et al. (2008)](#ref-peytonjones2008), abstract and introduction.

[^73]: [Henriksen et al. (2017)](#ref-henriksen2017), introduction.

[^74]: [Matsakis (2015)](#ref-matsakis2015), introduction.

[^75]: [Frigo, Leiserson and Randall (1998)](#ref-frigo1998), abstract.

[^76]: [von Behren, Condit and Brewer (2003)](#ref-vonbehren2003), abstract.

[^77]: [JEP 444](#ref-jep444), "Goals" and "Motivation".

[^78]: [Harris et al. (2005)](#ref-harris2005), introduction and performance section.

[^79]: [Clojure reference](#ref-clojurerefs), "Refs and Transactions".

[^80]: [Cascaval et al. (2008)](#ref-cascaval2008), results.

[^81]: [Dragojević et al. (2011)](#ref-dragojevic2011), abstract.

[^82]: [Yoo et al. (2013)](#ref-yoo2013), §5 and §6.2.

[^83]: [Intel, E3-1200 v3 specification update](#ref-intel-e3v3), errata summary table.

[^84]: [Intel white paper 604224 (2021)](#ref-intel604224), introduction.

[^85]: [Intel support article 000059422](#ref-intel000059422), introduction.

[^86]: [Linux kernel TAA documentation](#ref-linuxtaa), “Mitigation control” and “Default mitigations”; IBM Research on [POWER8](https://research.ibm.com/publications/transactional-memory-support-in-the-ibm-power8-processor) and [zEnterprise EC12](https://research.ibm.com/publications/the-scalability-of-disjoint-data-structures-on-a-new-hardware-transactional-memory-system).

[^87]: [FP-RISC repository README](https://github.com/hyperswine/fprisc/blob/main/README.md), native AOT and raw-ABI sections; [v1.0 ARC amendment](https://github.com/hyperswine/fprisc/blob/main/docs/2026-11-25-V1-ARC-AMENDMENT.md), §§0–2.

[^88]: [Infera repository README](https://github.com/hyperswine/NeoProlog/blob/main/README.md#L169-L266), declaration modes, tabling eligibility and effect checking.

[^89]: [QOS project page](../projects/qos.md), "An honest isolation model".

## References

1. <a id="ref-peytonjones1992"></a>Simon L. Peyton Jones. "Implementing Lazy Functional Languages on Stock Hardware: The Spineless Tagless G-machine." <em>Journal of Functional Programming</em> 2(2), 1992, pp. 127–202. DOI: <a href="https://doi.org/10.1017/S0956796800000319">10.1017/S0956796800000319</a>
2. <a id="ref-marlow2006"></a>Simon Marlow and Simon Peyton Jones. "Making a Fast Curry: Push/Enter vs. Eval/Apply for Higher-Order Languages." <em>Journal of Functional Programming</em> 16(4–5), 2006, pp. 415–449. DOI: <a href="https://doi.org/10.1017/S0956796806005995">10.1017/S0956796806005995</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2016/07/eval-apply.pdf">microsoft.com</a>
3. <a id="ref-flanagan1993"></a>Cormac Flanagan, Amr Sabry, Bruce F. Duba and Matthias Felleisen. "The Essence of Compiling with Continuations." <em>PLDI '93</em>, 1993, pp. 237–247. DOI: <a href="https://doi.org/10.1145/155090.155113">10.1145/155090.155113</a>. PDF: <a href="https://cormacflanagan.com/papers/pldi93.pdf">cormacflanagan.com</a>
4. <a id="ref-maurer2017"></a>Luke Maurer, Paul Downen, Zena M. Ariola and Simon Peyton Jones. "Compiling without Continuations." <em>PLDI '17</em>, 2017, pp. 482–494. DOI: <a href="https://doi.org/10.1145/3062341.3062380">10.1145/3062341.3062380</a>. PDF: <a href="https://pauldownen.com/publications/pldi17.pdf">pauldownen.com</a>
5. <a id="ref-sivaramakrishnan2020"></a>KC Sivaramakrishnan, Stephen Dolan, Leo White, Sadiq Jaffer, Tom Kelly, Anmol Sahoo, Sudha Parimala, Atul Dhiman and Anil Madhavapeddy. "Retrofitting Parallelism onto OCaml." <em>Proceedings of the ACM on Programming Languages</em> 4(ICFP), 2020. DOI: <a href="https://doi.org/10.1145/3408995">10.1145/3408995</a>. PDF: <a href="https://kcsrk.info/papers/retro-parallel_icfp_20.pdf">kcsrk.info</a>
6. <a id="ref-sivaramakrishnan2021"></a>KC Sivaramakrishnan, Stephen Dolan, Leo White, Tom Kelly, Sadiq Jaffer and Anil Madhavapeddy. "Retrofitting Effect Handlers onto OCaml." <em>PLDI '21</em>, 2021, pp. 206–221. DOI: <a href="https://doi.org/10.1145/3453483.3454039">10.1145/3453483.3454039</a>. PDF: <a href="https://arxiv.org/pdf/2104.00250v1.pdf">arXiv:2104.00250</a>
7. <a id="ref-minsky2008"></a>Yaron Minsky and Stephen Weeks. "Caml Trading: Experiences with Functional Programming on Wall Street." <em>Journal of Functional Programming</em> 18(4), 2008, pp. 553–564. DOI: <a href="https://doi.org/10.1017/S095679680800676X">10.1017/S095679680800676X</a>
8. <a id="ref-marlow2015"></a>Simon Marlow. "Fighting Spam with Haskell." <em>Engineering at Meta</em> (blog), 26 June 2015. Online: <a href="https://engineering.fb.com/2015/06/26/security/fighting-spam-with-haskell/">engineering.fb.com</a>
9. <a id="ref-marlow2014"></a>Simon Marlow, Louis Brandy, Jonathan Coens and Jon Purdy. "There Is No Fork: An Abstraction for Efficient, Concurrent, and Concise Data Access." <em>ICFP '14</em>, 2014, pp. 325–337. DOI: <a href="https://doi.org/10.1145/2628136.2628144">10.1145/2628136.2628144</a>. PDF: <a href="https://simonmar.github.io/bib/papers/haxl-icfp14.pdf">simonmar.github.io</a>
10. <a id="ref-reed2012"></a>Rick Reed. "Scaling to Millions of Simultaneous Connections." Erlang Factory SF Bay Area, 2012 (slides). PDF: <a href="https://www.erlang-factory.com/upload/presentations/558/efsf2012-whatsapp-scaling.pdf">erlang-factory.com</a>
11. <a id="ref-peytonjones1993"></a>Simon L. Peyton Jones and Philip Wadler. "Imperative Functional Programming." <em>POPL '93</em>, 1993, pp. 71–84. DOI: <a href="https://doi.org/10.1145/158511.158524">10.1145/158511.158524</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/1993/01/imperative.pdf">microsoft.com</a>
12. <a id="ref-miller2006"></a>Mark S. Miller. <em>Robust Composition: Towards a Unified Approach to Access Control and Concurrency Control</em>. PhD thesis, Johns Hopkins University, 2006. PDF: <a href="https://papers.agoric.com/assets/pdf/papers/robust-composition.pdf">papers.agoric.com</a>
13. <a id="ref-mettler2010"></a>Adrian Mettler, David Wagner and Tyler Close. "Joe-E: A Security-Oriented Subset of Java." <em>Network and Distributed System Security Symposium (NDSS)</em>, 2010. PDF: <a href="https://people.eecs.berkeley.edu/~daw/papers/joe-e-ndss10.pdf">berkeley.edu</a>
14. <a id="ref-caja2008"></a>The Caja team. "Caja: Defending Against Untrusted Javascript." Paper for the W3C security workshop, 2008. PDF: <a href="https://www.w3.org/2008/security-ws/papers/Caja_Defending_Against_Untrusted_Jav_.pdf">w3.org</a>
15. <a id="ref-hardenedjs"></a>Agoric and contributors. "Hardened JavaScript." Project documentation, accessed 15 December 2026. Online: <a href="https://hardenedjs.org/">hardenedjs.org</a>
16. <a id="ref-bracha2010"></a>Gilad Bracha, Peter von der Ahé, Vassili Bykov, Yaron Kashai, William Maddox and Eliot Miranda. "Modules as Objects in Newspeak." <em>ECOOP 2010</em>, LNCS 6183, 2010, pp. 405–428. DOI: <a href="https://doi.org/10.1007/978-3-642-14107-2_20">10.1007/978-3-642-14107-2_20</a>. PDF: <a href="https://bracha.org/newspeak-modules.pdf">bracha.org</a>
17. <a id="ref-melicher2017"></a>Darya Melicher, Yangqingwei Shi, Alex Potanin and Jonathan Aldrich. "A Capability-Based Module System for Authority Control." <em>ECOOP 2017</em>, LIPIcs 74, 2017. DOI: <a href="https://doi.org/10.4230/LIPIcs.ECOOP.2017.20">10.4230/LIPIcs.ECOOP.2017.20</a>. PDF: <a href="https://www.cs.cmu.edu/~aldrich/papers/ecoop17modules.pdf">cs.cmu.edu</a>
18. <a id="ref-austral"></a>Fernando Borretti. "Capability-Based Security." <em>The Austral Tutorial</em>, accessed 15 December 2026. Online: <a href="https://austral-lang.org/tutorial/capability-based-security">austral-lang.org</a>
19. <a id="ref-clebsch2017"></a>Sylvan Clebsch, Juliana Franco, Sophia Drossopoulou, Albert Mingkun Yang, Tobias Wrigstad and Jan Vitek. "Orca: GC and Type System Co-Design for Actor Languages." <em>Proceedings of the ACM on Programming Languages</em> 1(OOPSLA), 2017. DOI: <a href="https://doi.org/10.1145/3133896">10.1145/3133896</a>. PDF: <a href="https://www.ponylang.io/media/papers/orca_gc_and_type_system_co-design_for_actor_languages.pdf">ponylang.io</a>
20. <a id="ref-clebsch2015"></a>Sylvan Clebsch, Sophia Drossopoulou, Sebastian Blessing and Andy McNeil. "Deny Capabilities for Safe, Fast Actors." <em>AGERE! 2015</em>, 2015, pp. 1–12. DOI: <a href="https://doi.org/10.1145/2824815.2824816">10.1145/2824815.2824816</a>. PDF: <a href="https://soft.vub.ac.be/AGERE15/papers/AGERE_2015_paper_10.pdf">soft.vub.ac.be</a>
21. <a id="ref-lucassen1988"></a>J. M. Lucassen and D. K. Gifford. "Polymorphic Effect Systems." <em>POPL '88</em>, 1988, pp. 47–57. DOI: <a href="https://doi.org/10.1145/73560.73564">10.1145/73560.73564</a>
22. <a id="ref-koka"></a>Daan Leijen et al. <em>The Koka Programming Language</em> (language book), accessed 15 December 2026. Online: <a href="https://koka-lang.github.io/koka/doc/book.html">koka-lang.github.io</a>
23. <a id="ref-plotkin2009"></a>Gordon Plotkin and Matija Pretnar. "Handlers of Algebraic Effects." <em>ESOP 2009</em>, LNCS 5502, 2009, pp. 80–94. DOI: <a href="https://doi.org/10.1007/978-3-642-00590-9_7">10.1007/978-3-642-00590-9_7</a>
24. <a id="ref-brachthauser2020"></a>Jonathan Immanuel Brachthäuser, Philipp Schuster and Klaus Ostermann. "Effects as Capabilities: Effect Handlers and Lightweight Effect Polymorphism." <em>Proceedings of the ACM on Programming Languages</em> 4(OOPSLA), 2020. DOI: <a href="https://doi.org/10.1145/3428194">10.1145/3428194</a>
25. <a id="ref-scalacc"></a>Scala 3 Reference. "Capture Checking Basics" (experimental), accessed 15 December 2026. Online: <a href="https://docs.scala-lang.org/scala3/reference/experimental/capture-checking/basics.html">docs.scala-lang.org</a>
26. <a id="ref-barendsen1996"></a>Erik Barendsen and Sjaak Smetsers. "Uniqueness Typing for Functional Languages with Graph Rewriting Semantics." <em>Mathematical Structures in Computer Science</em> 6(6), 1996, pp. 579–612. DOI: <a href="https://doi.org/10.1017/S0960129500070109">10.1017/S0960129500070109</a>
27. <a id="ref-bernardy2018"></a>Jean-Philippe Bernardy, Mathieu Boespflug, Ryan R. Newton, Simon Peyton Jones and Arnaud Spiwack. "Linear Haskell: Practical Linearity in a Higher-Order Polymorphic Language." <em>Proceedings of the ACM on Programming Languages</em> 2(POPL), 2018. DOI: <a href="https://doi.org/10.1145/3158093">10.1145/3158093</a>
28. <a id="ref-jung2018"></a>Ralf Jung, Jacques-Henri Jourdan, Robbert Krebbers and Derek Dreyer. "RustBelt: Securing the Foundations of the Rust Programming Language." <em>Proceedings of the ACM on Programming Languages</em> 2(POPL), 2018. DOI: <a href="https://doi.org/10.1145/3158154">10.1145/3158154</a>
29. <a id="ref-vander2024"></a>Jeff Vander Stoep and Alex Rebert. "Eliminating Memory Safety Vulnerabilities at the Source." <em>Google Security Blog</em>, 25 September 2024. Online: <a href="https://security.googleblog.com/2024/09/eliminating-memory-safety-vulnerabilities-Android.html">security.googleblog.com</a>
30. <a id="ref-tofte2004"></a>Mads Tofte, Lars Birkedal, Martin Elsman and Niels Hallenberg. "A Retrospective on Region-Based Memory Management." <em>Higher-Order and Symbolic Computation</em> 17(3), 2004, pp. 245–265. DOI: <a href="https://doi.org/10.1023/B:LISP.0000029446.78563.a4">10.1023/B:LISP.0000029446.78563.a4</a>. PDF: <a href="https://elsman.com/pdf/retro.pdf">elsman.com</a>
31. <a id="ref-jim2002"></a>Trevor Jim, Greg Morrisett, Dan Grossman, Michael Hicks, James Cheney and Yanling Wang. "Cyclone: A Safe Dialect of C." <em>USENIX Annual Technical Conference</em>, 2002. PDF: <a href="https://static.usenix.org/events/usenix02/full_papers/jim/jim.pdf">usenix.org</a>
32. <a id="ref-vazou2014"></a>Niki Vazou, Eric L. Seidel and Ranjit Jhala. "LiquidHaskell: Experience with Refinement Types in the Real World." <em>Haskell Symposium 2014</em>, 2014, pp. 39–51. DOI: <a href="https://doi.org/10.1145/2633357.2633366">10.1145/2633357.2633366</a>. PDF: <a href="https://eric.seidel.io/pub/realworldliquid-haskell14.pdf">eric.seidel.io</a>
33. <a id="ref-zinzindohoue2017"></a>Jean-Karim Zinzindohoué, Karthikeyan Bhargavan, Jonathan Protzenko and Benjamin Beurdouche. "HACL*: A Verified Modern Cryptographic Library." <em>ACM CCS 2017</em>, 2017, pp. 1789–1806. DOI: <a href="https://doi.org/10.1145/3133956.3134043">10.1145/3133956.3134043</a>. PDF: <a href="https://acmccs.github.io/papers/p1789-zinzindohoueA.pdf">acmccs.github.io</a>
34. <a id="ref-agda"></a>The Agda Team. "What is Agda?" <em>Agda 2.9.0 documentation</em>, accessed 15 December 2026. Online: <a href="https://agda.readthedocs.io/en/stable/getting-started/what-is-agda.html">agda.readthedocs.io</a>
35. <a id="ref-brady2013"></a>Edwin Brady. "Idris, a General-Purpose Dependently Typed Programming Language: Design and Implementation." <em>Journal of Functional Programming</em> 23(5), 2013, pp. 552–593. DOI: <a href="https://doi.org/10.1017/S095679681300018X">10.1017/S095679681300018X</a>
36. <a id="ref-demoura2021"></a>Leonardo de Moura and Sebastian Ullrich. "The Lean 4 Theorem Prover and Programming Language." <em>CADE-28</em>, LNCS 12699, 2021, pp. 625–635. DOI: <a href="https://doi.org/10.1007/978-3-030-79876-5_37">10.1007/978-3-030-79876-5_37</a>. PDF: <a href="https://lean-lang.org/papers/lean4.pdf">lean-lang.org</a>
37. <a id="ref-xi-ats"></a>Hongwei Xi. "Applied Type System: An Approach to Practical Programming with Theorem-Proving." Manuscript (under consideration for the <em>Journal of Functional Programming</em>). PDF: <a href="https://www.cs.bu.edu/~hwxi/atslangweb/MYDATA/ATSfoundation.pdf">cs.bu.edu</a>
38. <a id="ref-rocq"></a>The Rocq Prover (formerly the Coq Proof Assistant). Project home page, accessed 15 December 2026. Online: <a href="https://rocq-prover.org/">rocq-prover.org</a>
39. <a id="ref-leroy2009"></a>Xavier Leroy. "Formal Verification of a Realistic Compiler." <em>Communications of the ACM</em> 52(7), 2009, pp. 107–115. DOI: <a href="https://doi.org/10.1145/1538788.1538814">10.1145/1538788.1538814</a>. PDF: <a href="https://xavierleroy.org/publi/compcert-CACM.pdf">xavierleroy.org</a>
40. <a id="ref-yang2011"></a>Xuejun Yang, Yang Chen, Eric Eide and John Regehr. "Finding and Understanding Bugs in C Compilers." <em>PLDI '11</em>, 2011, pp. 283–294. DOI: <a href="https://doi.org/10.1145/1993498.1993532">10.1145/1993498.1993532</a>. PDF: <a href="https://users.cs.utah.edu/~regehr/papers/pldi11-preprint.pdf">utah.edu</a>
41. <a id="ref-holzmann1997"></a>Gerard J. Holzmann. "The Model Checker SPIN." <em>IEEE Transactions on Software Engineering</em> 23(5), 1997, pp. 279–295. DOI: <a href="https://doi.org/10.1109/32.588521">10.1109/32.588521</a>. PDF: <a href="https://spinroot.com/gerard/pdf/inprint/ieee97.pdf">spinroot.com</a>
42. <a id="ref-jackson2019"></a>Daniel Jackson. "Alloy: A Language and Tool for Exploring Software Designs." <em>Communications of the ACM</em> 62(9), 2019, pp. 66–76. DOI: <a href="https://doi.org/10.1145/3338843">10.1145/3338843</a>. PDF: <a href="https://groups.csail.mit.edu/sdg/pubs/2019/alloy-cacm-18-feb-22-2019.pdf">mit.edu</a>
43. <a id="ref-newcombe2014"></a>Chris Newcombe, Tim Rath, Fan Zhang, Bogdan Munteanu, Marc Brooker and Michael Deardeuff. "Use of Formal Methods at Amazon Web Services." Amazon Web Services, 29 September 2014. PDF: <a href="https://lamport.azurewebsites.net/tla/formal-methods-amazon.pdf">lamport.azurewebsites.net</a>
44. <a id="ref-chong2020"></a>Nathan Chong, Byron Cook, Konstantinos Kallas, Kareem Khazem, Felipe R. Monteiro, Daniel Schwartz-Narbonne, Serdar Tasiran, Michael Tautschnig and Mark R. Tuttle. "Code-Level Model Checking in the Software Development Workflow." <em>ICSE-SEIP '20</em>, 2020, pp. 11–20. DOI: <a href="https://doi.org/10.1145/3377813.3381347">10.1145/3377813.3381347</a>. PDF: <a href="https://nchong.github.io/papers/icse-seip20.pdf">nchong.github.io</a>
45. <a id="ref-honda1998"></a>Kohei Honda, Vasco T. Vasconcelos and Makoto Kubo. "Language Primitives and Type Discipline for Structured Communication-Based Programming." <em>ESOP '98</em>, LNCS 1381, 1998, pp. 122–138. DOI: <a href="https://doi.org/10.1007/BFb0053567">10.1007/BFb0053567</a>. PDF: <a href="https://www.di.fc.ul.pt/~vv/papers/honda.vasconcelos.kubo_language-primitives.pdf">di.fc.ul.pt</a>
46. <a id="ref-takikawa2016"></a>Asumu Takikawa, Daniel Feltey, Ben Greenman, Max S. New, Jan Vitek and Matthias Felleisen. "Is Sound Gradual Typing Dead?" <em>POPL '16</em>, 2016, pp. 456–468. DOI: <a href="https://doi.org/10.1145/2837614.2837630">10.1145/2837614.2837630</a>. PDF: <a href="https://www2.ccs.neu.edu/racket/pubs/popl16-tfgnvf.pdf">neu.edu</a>
47. <a id="ref-greenman2019"></a>Ben Greenman, Asumu Takikawa, Max S. New, Daniel Feltey, Robert Bruce Findler, Jan Vitek and Matthias Felleisen. "How to Evaluate the Performance of Gradual Type Systems." <em>Journal of Functional Programming</em> 29, 2019. DOI: <a href="https://doi.org/10.1017/S0956796818000217">10.1017/S0956796818000217</a>. PDF: <a href="https://www2.ccs.neu.edu/racket/pubs/gtnffvf-jfp19.pdf">neu.edu</a>
48. <a id="ref-bauman2017"></a>Spenser Bauman, Carl Friedrich Bolz-Tereick, Jeremy Siek and Sam Tobin-Hochstadt. "Sound Gradual Typing: Only Mostly Dead." <em>Proceedings of the ACM on Programming Languages</em> 1(OOPSLA), 2017. DOI: <a href="https://doi.org/10.1145/3133878">10.1145/3133878</a>
49. <a id="ref-gao2017"></a>Zheng Gao, Christian Bird and Earl T. Barr. "To Type or Not to Type: Quantifying Detectable Bugs in JavaScript." <em>ICSE 2017</em>, 2017, pp. 758–769. DOI: <a href="https://doi.org/10.1109/ICSE.2017.75">10.1109/ICSE.2017.75</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2017/09/gao2017javascript.pdf">microsoft.com</a>
50. <a id="ref-gill1993"></a>Andrew Gill, John Launchbury and Simon L. Peyton Jones. "A Short Cut to Deforestation." <em>FPCA '93</em>, 1993, pp. 223–232. DOI: <a href="https://doi.org/10.1145/165180.165214">10.1145/165180.165214</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2016/07/deforestation-short-cut.pdf">microsoft.com</a>
51. <a id="ref-coutts2007"></a>Duncan Coutts, Roman Leshchinskiy and Don Stewart. "Stream Fusion: From Lists to Streams to Nothing at All." <em>ICFP '07</em>, 2007, pp. 315–326. DOI: <a href="https://doi.org/10.1145/1291151.1291199">10.1145/1291151.1291199</a>. PDF: <a href="https://www.cs.tufts.edu/~nr/cs257/archive/duncan-coutts/stream-fusion.pdf">tufts.edu</a>
52. <a id="ref-peytonjones2002"></a>Simon Peyton Jones and Simon Marlow. "Secrets of the Glasgow Haskell Compiler Inliner." <em>Journal of Functional Programming</em> 12(4–5), 2002, pp. 393–434. DOI: <a href="https://doi.org/10.1017/S0956796802004331">10.1017/S0956796802004331</a>
53. <a id="ref-peytonjones1991"></a>Simon L. Peyton Jones and John Launchbury. "Unboxed Values as First Class Citizens in a Non-Strict Functional Language." <em>FPCA 1991</em>, LNCS 523, 1991, pp. 636–666. DOI: <a href="https://doi.org/10.1007/3540543961_30">10.1007/3540543961_30</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/1991/01/unboxed-values.pdf">microsoft.com</a>
54. <a id="ref-jones1994"></a>Mark P. Jones. "Dictionary-Free Overloading by Partial Evaluation." <em>ACM SIGPLAN Workshop on Partial Evaluation and Semantics-Based Program Manipulation (PEPM '94)</em>, 1994. PDF: <a href="https://web.cecs.pdx.edu/~mpj/pubs/pepm94.pdf">pdx.edu</a>
55. <a id="ref-weeks2006"></a>Stephen Weeks. "Whole-Program Compilation in MLton." Talk slides, 16 September 2006. PDF: <a href="http://www.mlton.org/References.attachments/060916-mlton.pdf">mlton.org</a>
56. <a id="ref-reynolds1972"></a>John C. Reynolds. "Definitional Interpreters for Higher-Order Programming Languages." <em>Proceedings of the ACM Annual Conference</em>, 1972, pp. 717–740. DOI: <a href="https://doi.org/10.1145/800194.805852">10.1145/800194.805852</a>. PDF: <a href="https://homepages.inf.ed.ac.uk/wadler/papers/papers-we-love/reynolds-definitional-interpreters-1972.pdf">ed.ac.uk</a>
57. <a id="ref-cejtin2000"></a>Henry Cejtin, Suresh Jagannathan and Stephen Weeks. "Flow-Directed Closure Conversion for Typed Languages." <em>ESOP 2000</em>, LNCS 1782, 2000, pp. 56–71. DOI: <a href="https://doi.org/10.1007/3-540-46425-5_4">10.1007/3-540-46425-5_4</a>. PDF: <a href="https://ilyasergey.net/YSC4230-static/_static/papers/cc.pdf">ilyasergey.net</a>
58. <a id="ref-ullrich2019"></a>Sebastian Ullrich and Leonardo de Moura. "Counting Immutable Beans: Reference Counting Optimized for Purely Functional Programming." <em>IFL '19</em>, 2019. DOI: <a href="https://doi.org/10.1145/3412932.3412935">10.1145/3412932.3412935</a>. PDF: <a href="https://pp.ipd.kit.edu/uploads/publikationen/ullrich19counting.pdf">kit.edu</a>
59. <a id="ref-reinking2021"></a>Alex Reinking, Ningning Xie, Leonardo de Moura and Daan Leijen. "Perceus: Garbage Free Reference Counting with Reuse." <em>PLDI '21</em>, 2021, pp. 96–111. DOI: <a href="https://doi.org/10.1145/3453483.3454032">10.1145/3453483.3454032</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2021/06/perceus-pldi21.pdf">microsoft.com</a>
60. <a id="ref-lorenzen2023"></a>Anton Lorenzen, Daan Leijen and Wouter Swierstra. "FP²: Fully in-Place Functional Programming." <em>Proceedings of the ACM on Programming Languages</em> 7(ICFP), 2023, Article 198, 30 pp. DOI: <a href="https://doi.org/10.1145/3607840">10.1145/3607840</a>. PDF: <a href="https://webspace.science.uu.nl/~swier004/publications/2023-icfp.pdf">uu.nl</a>
61. <a id="ref-choi1999"></a>Jong-Deok Choi, Manish Gupta, Mauricio Serrano, Vugranam C. Sreedhar and Sam Midkiff. "Escape Analysis for Java." <em>OOPSLA '99</em>, 1999. DOI: <a href="https://doi.org/10.1145/320384.320386">10.1145/320384.320386</a>. PDF: <a href="https://faculty.cc.gatech.edu/~harrold/6340/cs6340_fall2009/Readings/choi99escape.pdf">gatech.edu</a>
62. <a id="ref-clinger1998"></a>William D. Clinger. "Proper Tail Recursion and Space Efficiency." <em>PLDI '98</em>, 1998, pp. 174–185. DOI: <a href="https://doi.org/10.1145/277650.277719">10.1145/277650.277719</a>. PDF: <a href="https://www.cs.tufts.edu/~nr/cs257/archive/will-clinger/proper-tail-space.pdf">tufts.edu</a>
63. <a id="ref-bernstein2014"></a>Philip A. Bernstein, Sergey Bykov, Alan Geller, Gabriel Kliot and Jorgen Thelin. "Orleans: Distributed Virtual Actors for Programmability and Scalability." Technical report MSR-TR-2014-41, Microsoft Research, 2014. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/Orleans-MSR-TR-2014-41.pdf">microsoft.com</a>
64. <a id="ref-akka"></a>Akka. "Introduction to Actors." <em>Akka core documentation</em>, accessed 15 December 2026. Online: <a href="https://doc.akka.io/libraries/akka-core/current/typed/actors.html">doc.akka.io</a>
65. <a id="ref-se0306"></a>John McCall, Doug Gregor, Konrad Malawski and Chris Lattner. "SE-0306: Actors." Swift Evolution proposal. Online: <a href="https://github.com/swiftlang/swift-evolution/blob/main/proposals/0306-actors.md">github.com/swiftlang/swift-evolution</a>
66. <a id="ref-blelloch1992"></a>Guy E. Blelloch. "NESL: A Nested Data-Parallel Language." Technical report CMU-CS-92-103, Carnegie Mellon University, 1992. PDF: <a href="https://www.cs.cmu.edu/~guyb/papers/Nesl2.0.pdf">cmu.edu</a>
67. <a id="ref-peytonjones2008"></a>Simon Peyton Jones, Roman Leshchinskiy, Gabriele Keller and Manuel M. T. Chakravarty. "Harnessing the Multicores: Nested Data Parallelism in Haskell." <em>FSTTCS 2008</em>, LIPIcs 2, 2008. DOI: <a href="https://doi.org/10.4230/LIPIcs.FSTTCS.2008.1769">10.4230/LIPIcs.FSTTCS.2008.1769</a>
68. <a id="ref-henriksen2017"></a>Troels Henriksen, Niels G. W. Serup, Martin Elsman, Fritz Henglein and Cosmin E. Oancea. "Futhark: Purely Functional GPU-Programming with Nested Parallelism and In-Place Array Updates." <em>PLDI '17</em>, 2017, pp. 556–571. DOI: <a href="https://doi.org/10.1145/3062341.3062354">10.1145/3062341.3062354</a>. PDF: <a href="https://www.futhark-lang.org/publications/pldi17.pdf">futhark-lang.org</a>
69. <a id="ref-matsakis2015"></a>Niko Matsakis. "Rayon: Data Parallelism in Rust." <em>Baby Steps</em> (blog), 18 December 2015. Online: <a href="https://smallcultfollowing.com/babysteps/blog/2015/12/18/rayon-data-parallelism-in-rust/">smallcultfollowing.com</a>
70. <a id="ref-frigo1998"></a>Matteo Frigo, Charles E. Leiserson and Keith H. Randall. "The Implementation of the Cilk-5 Multithreaded Language." <em>PLDI '98</em>, 1998, pp. 212–223. DOI: <a href="https://doi.org/10.1145/277650.277725">10.1145/277650.277725</a>
71. <a id="ref-vonbehren2003"></a>Rob von Behren, Jeremy Condit and Eric Brewer. "Why Events Are a Bad Idea (for High-Concurrency Servers)." <em>HotOS IX</em>, 2003. PDF: <a href="https://www.usenix.org/legacy/publications/library/proceedings/hotos03/tech/full_papers/vonbehren/vonbehren.pdf">usenix.org</a>
72. <a id="ref-jep444"></a>Ron Pressler and Alan Bateman. "JEP 444: Virtual Threads." OpenJDK, 2023. Online: <a href="https://openjdk.org/jeps/444">openjdk.org</a>
73. <a id="ref-harris2005"></a>Tim Harris, Simon Marlow, Simon Peyton Jones and Maurice Herlihy. "Composable Memory Transactions." <em>PPoPP '05</em>, 2005, pp. 48–60. DOI: <a href="https://doi.org/10.1145/1065944.1065952">10.1145/1065944.1065952</a>. PDF: <a href="https://www.microsoft.com/en-us/research/wp-content/uploads/2005/01/2005-ppopp-composable.pdf">microsoft.com</a>
74. <a id="ref-clojurerefs"></a>Clojure. "Refs and Transactions." <em>Clojure reference</em>, accessed 15 December 2026. Online: <a href="https://clojure.org/reference/refs">clojure.org</a>
75. <a id="ref-cascaval2008"></a>Calin Cascaval, Colin Blundell, Maged Michael, Harold W. Cain, Peng Wu, Stefanie Chiras and Siddhartha Chatterjee. "Software Transactional Memory: Why Is It Only a Research Toy?" <em>Communications of the ACM</em> 51(11), 2008, pp. 40–46. DOI: <a href="https://doi.org/10.1145/1400214.1400228">10.1145/1400214.1400228</a>. PDF: <a href="https://homepages.cwi.nl/~storm/teaching/reader/CascavalEtAl08.pdf">cwi.nl</a>
76. <a id="ref-dragojevic2011"></a>Aleksandar Dragojević, Pascal Felber, Vincent Gramoli and Rachid Guerraoui. "Why STM Can Be More Than a Research Toy." <em>Communications of the ACM</em> 54(4), 2011, pp. 70–77. DOI: <a href="https://doi.org/10.1145/1924421.1924440">10.1145/1924421.1924440</a>
77. <a id="ref-yoo2013"></a>Richard M. Yoo, Christopher J. Hughes, Konrad Lai and Ravi Rajwar. "Performance Evaluation of Intel Transactional Synchronization Extensions for High-Performance Computing." <em>SC '13</em>, 2013. DOI: <a href="https://doi.org/10.1145/2503210.2503232">10.1145/2503210.2503232</a>. PDF: <a href="https://pages.cs.wisc.edu/~rajwar/papers/SC13_TSX.pdf">wisc.edu</a>
78. <a id="ref-intel-e3v3"></a>Intel. <em>Intel Xeon Processor E3-1200 v3 Product Family: Specification Update</em> (erratum HSW136). PDF: <a href="https://www.intel.com/content/dam/www/public/us/en/documents/specification-updates/xeon-e3-1200v3-spec-update.pdf">intel.com</a>
79. <a id="ref-intel604224"></a>Intel. "Performance Monitoring Impact of Intel Transactional Synchronization Extension Memory Ordering Issue." White paper 604224, revision 1.4, June 2021. PDF: <a href="https://www.intel.com/content/dam/support/us/en/documents/processors/Performance-Monitoring-Impact-of-TSX-Memory-Ordering-Issue-604224.pdf">intel.com</a>
80. <a id="ref-intel000059422"></a>Intel. "Intel Transactional Synchronization Extensions (Intel TSX) Memory and Performance Monitoring Update for Intel Processors." Support article 000059422, accessed 15 December 2026. Online: <a href="https://www.intel.com/content/www/us/en/support/articles/000059422/processors.html">intel.com</a>
81. <a id="ref-linuxtaa"></a>The Linux kernel documentation. "TAA - TSX Asynchronous Abort." <em>Admin guide: hardware vulnerabilities</em>, accessed 15 December 2026. Online: <a href="https://docs.kernel.org/admin-guide/hw-vuln/tsx_async_abort.html">docs.kernel.org</a>
