# Source notes

## The running example

[Seed-table note](documents/seed-table.txt), [sign note](documents/signs.txt), and [event plan](documents/event-plan.txt) are original public teaching documents released with this example.
They describe an imaginary garden day. Each diagram works from the same three documents. Graphs and reports shown in the scenes are worked examples, with no measured scores or benchmark claims.

## Rules and patterns

- [Hearst, Automatic Acquisition of Hyponyms from Large Text Corpora](https://aclanthology.org/C92-2082/) shows how a recurring wording pattern can supply relation arguments from text. The seed-table example applies the idea to the rule “X leads Y.” It extracts LEADS from the seed note while leaving the sign note's differently phrased action untouched.
- [Roller et al., Hearst Patterns Revisited](https://aclanthology.org/P18-2057/) describes patterns as predefined and contrasts their narrower evidence with less constrained alternatives. Here the literal trigger explains both the observed match and the illustrated miss.

## Language-model extraction and entity resolution

- [Google Cloud generative AI glossary](https://docs.cloud.google.com/docs/ai-ml/generative-ai/glossary?hl=en) defines a large language model.
- [Neo4j Knowledge Graph Builder](https://neo4j.com/docs/neo4j-graphrag-python/current/user_guide_kg_builder.html) describes extracting entities and relations from text, representing them as nodes and links, and resolving duplicate nodes. Its default resolver merges names and labels that match exactly. The sign note provides stronger evidence for the teaching example by spelling out that M. Chen and Mara Chen are the same person.
- [AWS Entity Resolution user guide](https://docs.aws.amazon.com/entityresolution/latest/userguide/) describes matching and linking records across sources. The separate “check the text” scene shows how a reader can verify the model's proposed link against the sample notes. The purchase of trays is a hypothetical rejected link. The public plan says the table uses trays; it assigns no purchase to Mara.

## Schema-first and schema-free

- [Neo4j Knowledge Graph Builder](https://neo4j.com/docs/neo4j-graphrag-python/current/user_guide_kg_builder.html#guiding-the-extraction-with-a-graph-schema) documents predefined node and relationship types and extraction without a predefined or derived schema. The fixed example uses Person, Station and LEADS as an allowed relationship with those endpoints. The open example illustrates an extractor proposing a new label, POINTS_TO, for a link stated in the plan. Aligning candidate labels is a follow-up modeling choice, illustrated in the side-by-side comparison.

## GraphRAG community reports

- [Microsoft GraphRAG indexing overview](https://microsoft.github.io/graphrag/index/overview/) describes extracting a graph and generating community reports.
- [Microsoft GraphRAG indexing methods](https://microsoft.github.io/graphrag/index/methods/) describes generating a community report from member entities and relationships. The seed and tool groups in the diagrams are illustrative groupings of the sample connections, not algorithm output.
- [Edge et al., From Local to Global](https://www.microsoft.com/en-us/research/publication/from-local-to-global-a-graph-rag-approach-to-query-focused-summarization/) describes preparing summaries at indexing time and using them to answer broad questions across a collection. The example asks about overall setup tasks, then uses the original sign note to answer a more precise question.

## Side by side

The final sheet compares each method by what it produces and what a reader or builder still needs to check. The schema choice can guide both rule and model extraction. Community reports use an existing graph as input, so this stage can follow either extraction approach. The scenes describe each method's role without treating them as mutually exclusive products.
