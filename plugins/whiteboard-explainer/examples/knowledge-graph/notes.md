# Source notes

## The running example

The [meeting note](documents/seed-table.txt), [event plan](documents/event-plan.txt), and [chat message](documents/signs.txt) are fictional public teaching documents written for a seedling swap. All six chapters use those documents. The scenes show worked examples, not measured results.

## From documents to a graph

The [Neo4j Knowledge Graph Builder guide](https://neo4j.com/docs/neo4j-graphrag-python/current/user_guide_kg_builder.html) describes extracting entities and relationships as a graph. The diagram links a person to their assigned job using the meeting note, then links the job to its equipment using the plan. The plan mentions the job and trays but omits the person's name, which is why an exact name match alone does not find it.

## Rules and patterns

[Hearst's paper on automatic acquisition of hyponyms](https://aclanthology.org/C92-2082/) describes recognizing a relationship from a recurring wording pattern. The example adapts that mechanism to a different relation: the Japanese wording for “X is in charge of Y” in the meeting note supplies both ends of an assignment link. “Leave the tool lending to Miyamoto” expresses an assignment with words outside that rule. [Hearst Patterns Revisited](https://aclanthology.org/P18-2057/) discusses the narrower evidence of predefined patterns.

## Language-model extraction and entity resolution

The [Google Cloud glossary](https://docs.cloud.google.com/docs/ai-ml/generative-ai/glossary?hl=en) defines a large language model. The [Neo4j guide](https://neo4j.com/docs/neo4j-graphrag-python/current/user_guide_kg_builder.html) describes using one to propose entities and relationships, then resolving duplicates. The same meeting note supports the assignment for Miyamoto even though the wording differs. The [AWS Entity Resolution guide](https://docs.aws.amazon.com/entityresolution/latest/userguide/what-is-service.html) describes linking records across sources. Here the chat explicitly identifies Yui as Mori Yui. This is worked evidence, not the behavior of Neo4j's default exact-match resolver.

The [NIST generative AI profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence) discusses confabulation and verification against sources. The purchase link is a hypothetical model error. The plan only says that trays are used at seedling reception, so it cannot establish who bought them.

## Schema-first and schema-free

The [Neo4j schema guide](https://neo4j.com/docs/neo4j-graphrag-python/current/user_guide_kg_builder.html#guiding-the-extraction-with-a-graph-schema) describes defining permitted node and relationship types and extracting without a predefined or derived schema. The fixed example permits only Person, Task, and Person assigned to Task, so the plan's equipment relation falls outside it. The open example permits “uses” and illustrates a follow-up cleanup of two synonymous labels. That cleanup is a modeling choice in the example.

## GraphRAG community summaries

[Microsoft's GraphRAG indexing overview](https://microsoft.github.io/graphrag/index/overview/) and [indexing methods](https://microsoft.github.io/graphrag/index/methods/) describe extracting a graph, grouping related entities, and generating reports using each group's entities and relationships. The seedling reception and tool lending groups are illustrative groupings of links in the meeting note and plan, not algorithm output. [From Local to Global](https://www.microsoft.com/en-us/research/publication/from-local-to-global-a-graph-rag-approach-to-query-focused-summarization/) explains preparing community summaries during indexing and using them to answer broad questions. The example summaries omit tray placement. The chat supplies the exact location.

## Side by side

The table's effort entries are the operations illustrated above, not prices or relative runtime claims. Its risks are demonstrated omissions, unsupported links, or synonymous labels in this example. Its suggested uses follow from those outputs. Rules and language models extract relationships, a schema can guide extraction, and community summaries use an existing graph.
