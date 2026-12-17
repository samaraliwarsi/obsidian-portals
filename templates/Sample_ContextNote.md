### Overview
Write your folder overview, add links to your important files. This is a starter note to get you started. It displays unfinished tasks (checkboxes) from your folder. Replace your target folder name with `YourFolder` in the code. To show more items in the list, increase the `LIMIT` in the code. This requires the [Dataview](https://obsidian.md/plugins?id=dataview) plugin from Obsidian.

### Tasks
```dataview
TASK
FROM "YourFolder"
WHERE !completed
LIMIT 5
```

## Recents 
```dataview
TABLE file.tags AS "Tags"
FROM "YourFolder"
SORT file.mtime DESC
LIMIT 5
```