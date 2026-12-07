<!-- start: legacy -->
# Task 11: Rename product "name" to "title" without downtime

The mobile team wants products to have a `title` instead of a `name`. Old mobile app versions
will keep sending and reading `name` for a few months, and during deploys the old and new
API versions run at the same time against the same database.

- `POST /products` and `PATCH /products/:id` accept `title`. For now they also still accept
  `name` (treat it as the title). A create needs one of the two.
- Every product response includes both `title` and `name`, with the same value.
- Add a `title` column. Existing products must get a title from their name.
- Do not break the old API version that is still running during the deploy: it reads and
  writes the `name` column. Removing the old column is a later release, not this task.
- Add tests.
