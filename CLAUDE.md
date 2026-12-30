# VAES Studio update publishing

The installed extension checks this repository's `main` branch for updates.

When changing extension code or resources, commit and push those files to `main`. The `Publish VAES update feed` GitHub Action will add changed extension files to `version.json` automatically. If `CSXS/manifest.xml` has a higher version, the action uses it; otherwise it increments the patch version. Do not edit `version.json` by hand.

Updates to files under `tracker/` are not applied by the panel updater. Those still need a full ZXP installation.
