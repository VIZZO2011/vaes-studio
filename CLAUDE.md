# VAES Studio update publishing

The installed extension checks this repository's `main` branch for updates.

When changing extension code or resources, commit and push those files to `main`. The `Publish VAES update feed` GitHub Action will add changed extension files to `version.json` automatically. For an imported release bundle, keep its higher `version.json` version; otherwise the action uses a higher manifest version or increments the patch version.

Updates to files under `tracker/` are not applied by the panel updater. Those still need a full ZXP installation.
