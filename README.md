# Collection

**My Collections** is the PHP and MySQL application for Coins, Banknotes and Nips at https://collection.uxwithus.com. Nips is marked Coming Soon. GitHub is used for source control.

## Local preview

The Windows project directory is `C:\(ALI)\Projects\Collection`. Use the existing private local database and set `MC_DSN`, `MC_USER` and `MC_PASSWORD` in the process environment. For loopback development only, set `MC_PREVIEW=1` and run from the project root with PHP and PDO MySQL enabled.

```sh
php -S 127.0.0.1:8780 -t public public/index.php
```

Use `public/` as the document root. The root HTML and JavaScript files belong to the legacy static version. The active collection interface uses `app/` and `css/`.

## Data and photos

For a fresh database the schema files are `database/schema.sql`, `database/access.sql` and `database/coin_images.sql`, in that order. Existing databases should receive only unapplied changes. Account setup, inventory imports, private configuration, database backups and reports stay local.

Banknote WebP files live in `images/banknotes/`. Canadian coin photos live in `images/coins/Canada/`. The local CLI script `database/match_coin_images.php` reads the preview database and writes the two review CSVs to `exports/`. Use `--apply` only after reviewing proposed links. It inserts missing catalog links without replacing existing links or editing inventory.
