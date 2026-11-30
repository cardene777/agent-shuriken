---
topic: indexing
subject: MUD 2, its Store tables, World, and indexers, and its release state
checked: 2026-11-30
source: Lattice, MUD documentation (Store and World introductions, indexer pages) and the latticexyz/mud repository on main, read 2026-11-30 (IStoreEvents.sol, StoreCore.sol, the store-indexer and store-sync packages, and the store-sync changelog), its releases, and the @latticexyz packages on the npm registry; Lattice, its winding-down post and announcement thread (April 2026); the latticexyz/dozer repository
---

# MUD 2 is feature complete and Lattice has wound down, so a design pins 2.2.23

MUD is an open-source framework from Lattice for on-chain apps, and every example its documentation lists is a game. The first version, described in material from 2022 and early 2023, made each component and each system its own contract registered in a central World contract. MUD 2 replaced those components as separate contracts with Store tables, and the current documentation does not describe the first version.

Store replaces Solidity's own storage. It keeps the app's data as rows of typed tables, packed in storage, which other contracts can read without custom `view` functions, and new tables can be registered after deployment. Store emits an event for every write: `Store_SetRecord`, `Store_SpliceStaticData`, `Store_SpliceDynamicData`, and `Store_DeleteRecord`. Registering a table writes a row of Store's internal `Tables` table, so it emits `Store_SetRecord` too.

The World sits on Store and adds logic and access control. A call reaches the World first; the World checks the caller's access and then calls the system. Systems hold no state, and the World keeps the data. A namespace separates access and data; anyone can claim an unused namespace and add tables and systems to it. A system in the root namespace skips the access check, and only the World's owner can place one there. The documentation compares the World to the facets of a Diamond, except that anyone can claim a namespace and extend the World.

MUD's indexers copy every table from the Store events into an off-chain database without app-specific handlers. The package `@latticexyz/store-indexer` ships the commands `sqlite-indexer`, which keeps the events and the latest data in SQLite and suits small amounts of data; `postgres-indexer`, which keeps only the events in PostgreSQL; `postgres-decoded-indexer`, which keeps the events and the decoded latest data in PostgreSQL; and `postgres-frontend`, which serves the PostgreSQL data. The documentation marks its SQL API as experimental. In April 2026 Lattice open-sourced Dozer, a high-performance MUD indexer it had planned to offer as a hosted service, under MIT. The client library `@latticexyz/store-sync` keeps the screens in sync with the chain, into zustand, RECS, SQLite, PostgreSQL, or Stash.

MUD's indexers follow the `safe` block by default, set with `FOLLOW_BLOCK_TAG` (`latest`, `safe`, or `finalized`), and clients follow `latest`; the store-sync changelog says indexers default to `safe` to avoid issues with reorgs, and no code read undoes a block that was reorganized away. The SQLite indexer resumes from the block after the last one it stored, starts from `START_BLOCK` (0 by default) on an empty database, and recreates its database when its schema version changes. Each Store event names its table and key, so replaying the events rebuilds every table.

The latest release is 2.2.23, published on 2025-08-26, under the MIT license, and the repository is not archived. The last commit on `main` is from 2025-09-30, and after it only snapshot builds `2.2.24-<commit>` from other branches reached npm, the last on 2026-04-10. In April 2026 Lattice announced that it is winding down; its post says MUD is feature complete, audited by OpenZeppelin, and fully open source, that the migration tool that moves whole worlds between chains is available to any MUD project, and it names no one to maintain MUD. Redstone, Lattice's chain, shut down on 2026-05-15 at 23:59 UTC, while the documentation still lists a hosted indexer for it.

For a design:

- Pin 2.2.23 for every `@latticexyz` package, take no snapshot build, and plan for the team to fix MUD itself, since Lattice has wound down and named no maintainer
- With MUD, the indexing decision is which of MUD's indexers or Dozer to run, not which handlers to write, since they copy every table; the app's data model is then Store tables in one World
- Run the indexer yourself with `FOLLOW_BLOCK_TAG` set to `finalized`, so the checklist's reorg rule holds, and with `START_BLOCK` at the World's deployment block, so the index can be rebuilt by deleting its database and replaying from there
- Name the World's owner, who alone can place systems in the root namespace, and who owns each namespace the app claims
- Describe MUD by its version 2 tables and World, never by the first version's component contracts
