---
name: "patent-law-primer"
description: "Provides accurate, conservative patent-law guidance for analyzing dead software and electronics patents. Use when generating autopsy reports, labeling statutory findings, classifying weak claim shapes, or reviewing claim language against §101, §102, §103, and §112."
license: "MIT"
metadata:
  author: "Exhume"
  version: "1.0.0"
---

# Patent law primer

> **This skill is research support, not legal advice.** Nothing here creates an attorney-client relationship or constitutes legal counsel. Consult a licensed patent attorney for any filing, prosecution, or enforcement decision.

## Overview

This skill documents the statutory framework applied by the Exhume autopsy feature. It covers 35 U.S.C. §101, §102, §103, and §112, the taxonomy of weak claim shapes used by the failure library, and the rules for labeling findings as found in record vs inferred. The goal is accurate, plain-English analysis that a non-lawyer can follow.

---

## 35 U.S.C. §101: Patent eligibility (Alice two-step)

### What §101 covers

§101 defines the categories of patentable subject matter: process, machine, manufacture, or composition of matter. The Supreme Court has carved out exceptions: laws of nature, natural phenomena, and abstract ideas are not patentable. Software and business-method claims frequently fail under the abstract-idea exception.

### The Alice two-step (Mayo/Alice framework)

The USPTO applies a two-step test derived from *Alice Corp. v. CLS Bank International* (2014) and *Mayo Collaborative Services v. Prometheus Laboratories* (2012).

**Step 1, Is the claim directed to an exception?**

Determine whether the claim, as a whole, is directed to an abstract idea, law of nature, or natural phenomenon. For software patents, common abstract ideas include:

- Mathematical concepts (formulas, calculations, algorithms)
- Certain methods of organizing human activity (fundamental economic practices, managing personal behavior or relationships)
- Mental processes (concepts performed in the human mind)

If the claim is not directed to an exception, it passes §101 and no further analysis is needed.

**Step 2, Does the claim add significantly more?**

If the claim is directed to an exception, determine whether the additional elements, considered individually and as an ordered combination, add significantly more than the exception itself. "Significantly more" means an inventive concept: something beyond well-understood, routine, conventional activity.

Generic computer implementation (using a generic processor, memory, or network to run an abstract idea) does not add significantly more. A specific, unconventional technical improvement to the functioning of the computer or the network can.

### Common §101 findings in software patents

- Claim recites an abstract idea (data manipulation, organizing information) with the only additional element being "on a computer" or "over a network."
- Claim recites a mathematical formula applied to a generic processor.
- Method claim that could be performed mentally or with pencil and paper, with computer steps appended.

### Labeling rule for §101

- **Found in record:** an office action explicitly citing §101 with the two-step analysis is present in the prosecution history.
- **Inferred:** no prosecution-record rejection for §101 exists; the finding is based on claim analysis alone.

---

## 35 U.S.C. §102: Anticipation (novelty)

### What §102 covers

§102 requires that the claimed invention be novel. A claim is anticipated, and therefore invalid or unpatentable, if a single prior-art reference discloses every element of the claim, arranged as in the claim.

Key points:

- Anticipation requires a **single reference**. You cannot combine two references to anticipate (that is obviousness under §103).
- Every element must be present in that reference, explicitly or inherently.
- Inherent disclosure: an element is inherently disclosed if it necessarily results from what the reference teaches, even if not explicitly stated.

### Prior-art categories under post-AIA §102(a)

Under the America Invents Act (AIA, effective March 16, 2013), prior art includes:

- Patents and published patent applications effective before the effective filing date of the claimed invention.
- Printed publications, public uses, sales, or other disclosures before the effective filing date.

Post-AIA §102(b)(1) excepts the inventor's own disclosures made one year or less before the effective filing date.

Pre-AIA §102 (for applications filed before March 16, 2013) is different: §102(b) barred a patent if the invention was patented, described in a printed publication, in public use or on sale more than one year before the US filing date, and §102(a) and (e) looked to the date of invention.

### Distinguishing anticipation from obviousness

If a claim element is missing from the single reference, anticipation fails. The examiner must then consider whether the missing element would have been obvious to combine from other references (§103). Never conflate the two.

### Labeling rule for §102

- **Found in record:** an office action with a §102 rejection citing a specific prior-art reference is in the prosecution history.
- **Inferred:** no prosecution §102 rejection exists; the finding comes from examining the claims against known prior art without a formal record.

---

## 35 U.S.C. §103: Obviousness

### What §103 covers

§103 bars a patent if the differences between the claimed invention and the prior art are such that the invention would have been obvious to a person of ordinary skill in the pertinent art (POSITA) at the time the invention was made.

### The Graham factors

Courts and the USPTO apply the framework from *Graham v. John Deere Co.* (1966):

1. The scope and content of the prior art.
2. The differences between the prior art and the claims.
3. The level of ordinary skill in the pertinent art.
4. Secondary considerations (objective indicia of non-obviousness): commercial success, long-felt need, failure of others, unexpected results.

### KSR and the flexible approach

*KSR International Co. v. Teleflex Inc.* (2007) rejected a rigid requirement that the prior art itself teach or suggest the combination. Instead, the court applies a flexible approach: a combination is obvious if it uses a known technique to improve a similar device or method in the same way, if it combines prior-art elements that have known, predictable results, or if the combination was obvious to try with a reasonable expectation of success.

This means software patents are frequently rejected under §103 when multiple references together disclose every claim element and a skilled person would have had reason to combine them.

### Labeling rule for §103

- **Found in record:** an office action with a §103 rejection citing specific prior-art references and a reason to combine them is in the prosecution history.
- **Inferred:** no prosecution §103 rejection exists; the finding comes from claim analysis against known art without a formal record.

---

## 35 U.S.C. §112: Specification requirements

§112 covers four distinct requirements. Each is a separate basis for rejection or invalidity.

### §112(a): Written description

The specification must contain a written description of the invention sufficient to show the inventor possessed the full scope of the claimed invention at the time of filing. For software claims, this means the specification must describe the specific algorithms or functional implementation, not just the result.

**Common failure:** a broad functional claim (e.g., "a processor configured to analyze data") with no specification disclosure of how the analysis is performed.

### §112(a): Enablement

The specification must enable a person of ordinary skill in the art to make and use the full scope of the claimed invention without undue experimentation. For software, this usually tracks written description: if the algorithm is not described, it cannot be enabled.

### §112(b): Definiteness

Claims must particularly point out and distinctly claim the subject matter the inventor regards as the invention. Indefinite claims fail this requirement. Common indefiniteness issues in software patents:

- Functional claiming without structural support ("means for" or "configured to" language paired with an inadequate specification).
- Terms of degree without a standard ("substantially," "approximately," "efficient").
- Unclear antecedent basis (a claim element refers to "the method" or "the system" when no method or system has been introduced).

### §112(f): Means-plus-function (MPF)

A "means for" limitation is construed to cover only the structure disclosed in the specification and its equivalents. If the specification discloses no corresponding structure for a means-plus-function element, the claim is indefinite. Post-*Alice*, purely functional software claims with no algorithmic structure in the specification often fail under both §101 and §112.

### Antecedent basis

A claim term that uses a definite article ("the" or "said") must refer back to a term previously introduced with "a" or "an." Missing antecedent basis makes a claim indefinite under §112(b).

### Labeling rule for §112

- **Found in record:** an office action with a §112 rejection specifying the sub-section (written description, enablement, or definiteness) is in the prosecution history.
- **Inferred:** no prosecution §112 rejection exists; the finding comes from reading the claims and specification.

---

## Weak claim shape taxonomy

The failure library indexes loophole patterns by a short slug. Use these slugs consistently when writing failure-library entries.

| Slug | Shape | Applicable statutes |
|------|-------|---------------------|
| `abstract-idea-plus-generic-computer` | Claim recites an abstract idea (data manipulation, algorithm, economic practice) implemented on a generic processor, network, or computer without a specific technical improvement. | §101 |
| `result-without-algorithm` | Claim claims a result or output ("a system that determines X") without reciting how the result is achieved; specification lacks algorithmic disclosure. | §101, §112(a) |
| `functional-at-point-of-novelty` | The only novel element of the claim is recited purely functionally with no structural or algorithmic support in the specification. | §112(b), §112(f) |
| `single-reference-anticipation` | Every element of the claim, including the allegedly novel element, is disclosed in a single prior-art reference. | §102 |
| `obvious-combination-known-elements` | Claim combines known elements from multiple references in a way that produces predictable results; a POSITA would have had reason to combine them. | §103 |
| `missing-antecedent-basis` | A claim uses "the" or "said" to refer to an element not introduced earlier in the same claim or an incorporated claim. | §112(b) |
| `overbroad-functional-claim` | Independent claim is broader than what the specification describes or enables, capturing functional territory without adequate written description. | §112(a) |
| `mental-steps-claim` | Method claim steps could be performed entirely in the human mind or with pencil and paper; computer steps are nominal or post-solution. | §101 |
| `printed-matter-doctrine` | Claim limitation is directed to informational content rather than a functional relationship between the content and a substrate or process. | §101 |
| `means-plus-function-no-structure` | "Means for" or functional claiming with no corresponding structure in the specification, making the claim indefinite. | §112(b), §112(f) |

---

## Found-vs-inferred labeling rules

Every statutory finding in an autopsy report must carry one of two labels.

### Found in prosecution record

Use this label when:

- The prosecution history (office actions, rejections, interview summaries) explicitly raises the statutory issue.
- An examiner rejection under §101, §102, §103, or §112 is present in the record and the finding is derived from that rejection.
- An applicant amendment or argument acknowledges the issue.

Do not upgrade an inferred finding to "found" based on the claims alone, even if the statutory basis seems clear.

### Inferred from claims

Use this label when:

- No prosecution-record evidence for the statutory issue exists (prosecution history is unavailable, or the patent expired without examination, or no relevant office action was issued).
- The finding comes from reading the claims and specification without a formal examiner rejection.
- The patent status is lapsed or expired due to maintenance fees or term, with no statutory rejection in the record.

### Prosecution-record unavailable notice

When the prosecution history is not available (the `prosecutionHistory` field is null or the `rejections` array is empty), the report must include a plain statement: "Prosecution record unavailable. Statutory analysis inferred from claims only." All findings in that report are labeled "Inferred from claims."

---

## Maintenance-fee and term deaths

Not all dead patents died from statutory rejection. If a patent's status is `lapsed` (maintenance fees unpaid) or `expired` (20-year term ended) and there is no prosecution record showing §101, §102, §103, or §112 rejection, the cause of death is administrative, not statutory. The autopsy must state this explicitly and must not invent a statutory cause of death.

---

## Accuracy and conservatism rules

1. Do not assert a statutory basis unless the claim language or prosecution record supports it.
2. Do not label a finding "found in record" unless the record actually contains it.
3. Do not invent prior-art references. If no specific reference is cited in the record, say that the analysis is inferred.
4. Do not combine §102 references to show anticipation. That is §103, not §102.
5. When uncertain whether a claim element is "significantly more" under Alice step 2, state the uncertainty rather than assuming either direction.
6. This guidance covers US patents only. It does not apply to PCT, EP, or other foreign prosecution.
