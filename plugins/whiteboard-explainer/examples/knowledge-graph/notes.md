# Source notes

The scene builds a graph from three teaching sentences. [Document 1](documents/document-1.txt) mentions Marie Curie's research, [Document 2](documents/document-2.txt) records her 1903 Nobel Prize in Physics under the name Madame Curie, and [Document 3](documents/document-3.txt) says that Pierre Curie discovered radium.
The Japanese triples, JSON, matching scores, communities, and comparative costs on the board are instructional examples. Their values do not come from running the models or benchmarking services.

The publication year follows the cited venue when available. For papers introduced as preprints in the survey, the board uses the year of the cited preprint.
A dash marks an arXiv identifier or official repository that was unavailable or inapplicable. A project or documentation link appears in that column when it is the primary reference.

## Rules and patterns

Chapter two reuses the three documents from chapter one. Two separate teaching sentences appear under “Other documents” to demonstrate learning and applying a pattern. The Japanese wording is under `teachingMaterial` in [the story](story.json). The sentences are designed examples.

- Pierre Curie found radium.
- Marie Curie found polonium.

The Hearst paper demonstrates lexico-syntactic patterns for hyponyms. The example applies the same idea of matching a recurring phrase to other relations. Roller et al. appears as a page reference.

| Method | Publication | arXiv | Official implementation or reference |
| --- | --- | --- | --- |
| Hearst patterns | Hearst. [Automatic Acquisition of Hyponyms from Large Text Corpora](https://aclanthology.org/C92-2082/), COLING 1992 | — | — |
| DIPRE | Brin. [Extracting Patterns and Relations from the World Wide Web](https://research.google/pubs/extracting-patterns-and-relations-from-the-world-wide-web/), WebDB 1998 | — | — |
| Snowball | Agichtein & Gravano. [Snowball: Extracting Relations from Large Plain-Text Collections](https://doi.org/10.1145/336597.336644), ACM Digital Libraries (ACM DL) 2000 | — | — |
| Hearst Patterns Revisited | Roller et al. [Hearst Patterns Revisited: Automatic Hypernym Detection from Large Text Corpora](https://aclanthology.org/P18-2057/), ACL 2018 | — | — |
| spaCy Matcher and DependencyMatcher | [Rule-based matching documentation](https://spacy.io/usage/rule-based-matching) | — | [explosion/spaCy](https://github.com/explosion/spaCy) |

## Open information extraction and distant supervision

Chapter three uses the same three Curie documents. The fact table linking Pierre Curie to radium and the sentence “Pierre Curie gave a lecture about radium.” were designed for the lesson. The sentence illustrates how a match on both names can teach the wrong relation.

| Method | Publication | arXiv | Official implementation or reference |
| --- | --- | --- | --- |
| TextRunner | [Open Information Extraction from the Web](https://ijcai.org/proceedings/2007/429), IJCAI 2007 | — | — |
| ReVerb | [Identifying Relations for Open Information Extraction](https://aclanthology.org/D11-1142/), EMNLP 2011 | — | [knowitall/reverb](https://github.com/knowitall/reverb) |
| Stanford OpenIE | [Leveraging Linguistic Structure For Open Domain Information Extraction](https://aclanthology.org/P15-1034/), ACL-IJCNLP 2015 | — | [stanfordnlp/CoreNLP](https://github.com/stanfordnlp/CoreNLP) |
| Distant supervision | [Distant supervision for relation extraction without labeled data](https://aclanthology.org/P09-1113/), ACL-IJCNLP 2009 | — | — |
| NELL | [Toward an Architecture for Never-Ending Language Learning](https://ojs.aaai.org/index.php/AAAI/article/view/7519), AAAI 2010, and [Never-Ending Learning](https://www.cs.cmu.edu/afs/cs/usr/mitchell/ftp/pubs/NELL_aaai15.pdf), AAAI 2015 | — | [Read the Web](https://rtw.ml.cmu.edu/rtw/) |
| Knowledge Vault | [Knowledge Vault: A Web-Scale Approach to Probabilistic Knowledge Fusion](https://doi.org/10.1145/2623330.2623623), KDD 2014 | — | — |
| DeepDive | [DeepDive: Declarative Knowledge Base Construction](https://pmc.ncbi.nlm.nih.gov/articles/PMC5361060/), Communications of the ACM 2017, and Incremental Knowledge Base Construction Using DeepDive, PVLDB 2015 | [1502.00731](https://arxiv.org/abs/1502.00731) (2015 paper) | [HazyResearch/deepdive](https://github.com/HazyResearch/deepdive) |

## Learned extraction models

| Method | Publication | arXiv | Official implementation or reference |
| --- | --- | --- | --- |
| REBEL | [REBEL: Relation Extraction By End-to-end Language generation](https://aclanthology.org/2021.findings-emnlp.204/), Findings of EMNLP 2021 | — | [Babelscape/rebel](https://github.com/Babelscape/rebel), [rebel-large model](https://huggingface.co/Babelscape/rebel-large) |
| GLiNER | [GLiNER: Generalist Model for Named Entity Recognition using Bidirectional Transformer](https://aclanthology.org/2024.naacl-long.300/), NAACL 2024 | [2311.08526](https://arxiv.org/abs/2311.08526) | [urchade/GLiNER](https://github.com/urchade/GLiNER) |

## LLM extraction

| Method | Publication | arXiv | Official implementation or reference |
| --- | --- | --- | --- |
| SPIRES / OntoGPT | [Structured Prompt Interrogation and Recursive Extraction of Semantics (SPIRES): a method for populating knowledge bases using zero-shot learning](https://doi.org/10.1093/bioinformatics/btae104), Bioinformatics 2024 | — | [monarch-initiative/ontogpt](https://github.com/monarch-initiative/ontogpt) |
| iText2KG | [iText2KG: Incremental Knowledge Graphs Construction Using Large Language Models](https://dblp.org/rec/conf/wise/LairgiMCBC24.html), WISE 2024 | [2409.03284](https://arxiv.org/abs/2409.03284) | [AuvaLab/itext2kg](https://github.com/AuvaLab/itext2kg) |
| KGGen | KGGen: Extracting Knowledge Graphs from Plain Text with Language Models, NeurIPS 2025 | [2502.09956](https://arxiv.org/abs/2502.09956) | [stair-lab/kg-gen](https://github.com/stair-lab/kg-gen) |
| LangChain LLMGraphTransformer | [Graph construction documentation](https://python.langchain.com/docs/how_to/graph_constructing/) | — | [langchain-ai/langchain-experimental](https://github.com/langchain-ai/langchain-experimental) |
| LlamaIndex PropertyGraphIndex | [Property graph index documentation](https://docs.llamaindex.ai/en/stable/module_guides/indexing/lpg_index_guide/) | — | [run-llama/llama_index](https://github.com/run-llama/llama_index) |
| Neo4j LLM Knowledge Graph Builder | [Neo4j Labs project](https://neo4j.com/labs/genai-ecosystem/llm-graph-builder/) | — | [neo4j-labs/llm-graph-builder](https://github.com/neo4j-labs/llm-graph-builder) |

## Entity resolution

| Method | Publication | arXiv | Official implementation or reference |
| --- | --- | --- | --- |
| Fellegi–Sunter | [A Theory for Record Linkage](https://doi.org/10.1080/01621459.1969.10501049), JASA 1969 | — | See Splink for an implementation |
| Ditto | [Deep Entity Matching with Pre-Trained Language Models](https://doi.org/10.14778/3421424.3421431), PVLDB, volume 14 | [2004.00584](https://arxiv.org/abs/2004.00584) | [megagonlabs/ditto](https://github.com/megagonlabs/ditto) |
| Splink | Project documentation | — | [moj-analytical-services/splink](https://github.com/moj-analytical-services/splink) |
| dedupe | Project documentation | — | [dedupeio/dedupe](https://github.com/dedupeio/dedupe) |
| AWS Entity Resolution | [AWS Entity Resolution documentation](https://docs.aws.amazon.com/entityresolution/) | — | Managed service |

## Graph-based retrieval

| Method | Publication | arXiv | Official implementation or reference |
| --- | --- | --- | --- |
| GraphRAG | From Local to Global: A Graph RAG Approach to Query-Focused Summarization, 2024 preprint | [2404.16130](https://arxiv.org/abs/2404.16130) | [microsoft/graphrag](https://github.com/microsoft/graphrag) |
| LazyGraphRAG | [LazyGraphRAG: Setting a new standard for quality and cost](https://www.microsoft.com/en-us/research/blog/lazygraphrag-setting-a-new-standard-for-quality-and-cost/), Microsoft Research, November 2024 | — | Microsoft Research project article |
| LightRAG | [LightRAG: Simple and Fast Retrieval-Augmented Generation](https://aclanthology.org/2025.findings-emnlp.568/), Findings of EMNLP 2025 | [2410.05779](https://arxiv.org/abs/2410.05779) (2024 preprint) | [HKUDS/LightRAG](https://github.com/HKUDS/LightRAG) |
| HippoRAG | HippoRAG: Neurobiologically Inspired Long-Term Memory for Large Language Models, NeurIPS 2024 | [2405.14831](https://arxiv.org/abs/2405.14831) | [OSU-NLP-Group/HippoRAG](https://github.com/OSU-NLP-Group/HippoRAG) |
| HippoRAG 2 | From RAG to Memory: Non-Parametric Continual Learning for Large Language Models, ICML 2025 | [2502.14802](https://arxiv.org/abs/2502.14802) | [OSU-NLP-Group/HippoRAG](https://github.com/OSU-NLP-Group/HippoRAG) |
| Zep / Graphiti | Zep: A Temporal Knowledge Graph Architecture for Agent Memory, 2025 preprint | [2501.13956](https://arxiv.org/abs/2501.13956) | [getzep/graphiti](https://github.com/getzep/graphiti) |

## Surveys

| Publication | Venue | arXiv | Official implementation or reference |
| --- | --- | --- | --- |
| A Comprehensive Survey on Automatic Knowledge Graph Construction | 2023 preprint | [2302.05019](https://arxiv.org/abs/2302.05019) | — |
| Unifying Large Language Models and Knowledge Graphs: A Roadmap | IEEE TKDE 2024 | [2306.08302](https://arxiv.org/abs/2306.08302) | — |
| LLM-empowered knowledge graph construction: A survey | 2025 preprint | [2510.20345](https://arxiv.org/abs/2510.20345) | — |
