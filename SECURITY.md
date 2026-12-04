# Security

## Reporting

This repository is private, so GitHub's private vulnerability reporting is not available yet.
Until it is public, report a vulnerability to the owner directly, through whoever gave you access to this repository.
Please don't open an issue or a pull request for it.

Private vulnerability reporting is turned on when the repository goes public.
From then on, use "Report a vulnerability" on this repository's Security tab.

## Scope

Sentinel runs on one person's computer and accepts connections only from that computer.
In scope:

- anything that lets another website, another machine, or another user on the same machine read or change the data;
- anything that sends the user's data off their machine;
- anything that exposes the Redbark API key in `settings.env`.
