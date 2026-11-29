# 0023 — Level 10's story moves on: next jobs, files that stay, copying the disks across

**Context.** Simon, after replaying Level 10 on 29 November 2026:

- **Traces after an edit.** "On step 4 I can click on a cloudling and follow the network
  log for the previous run. If I change one thing, such as adding NFS 2049 outbound to
  the ec2-sg, I can no longer access those logs for each cloudling."
- **Amnesia.** At step 1 the first artist uploads frame 12, and the second gets it and
  says "Got frame 12, colouring it now". Two steps later the same artists upload frame
  12 again, and the second asks "Is frame 12 in yet?". "This all makes no sense if we
  assume these are actual artists."
- **His proposal.** Setting up EFS copies the files from each EBS store. By step 3 the
  first artist has finished frame 13 and the second asks for it, while the third still
  asks for frame 12. "Doing something like rsync or datasync is an opportunity to teach
  a lesson, and it avoids the redundancy of a cloudling doing something successfully
  on step 1 and then having amnesia two steps later and doing it again."

**AWS facts behind the copy.**

- **DataSync** can copy into EFS from NFS and SMB file servers, among others
  ([Using AWS DataSync to transfer data](https://docs.aws.amazon.com/efs/latest/ug/trnsfr-data-using-datasync.html)).
- **It can't read an EBS volume directly.** The volume would have to be shared over NFS
  or SMB first
  ([AWS re:Post](https://www.repost.aws/questions/QUk8Ofx1BUTfWN8BoYY5aKng/one-way-data-sync-between-ebs-to-efs)).
- **For a few files, the server copies them itself.** It has both mounted, so it can copy
  its own disk into the mounted folder, for example with rsync. That copy is NFS traffic
  from the server, so it needs the same security group (and network ACL) path as any
  file request.

**Decision.**

- **Traces stay readable.** After any change (an edit, or the narrator moving the
  Cloudlings on), clicking a Cloudling still opens its journey from the last flight,
  with a note: "This is from your last flight. Things have changed since, so fly again
  to see what happens now." The side panel still waits for a new flight before judging.
- **Next jobs** (`changes` on a kite, from a narrator step on). In Level 10, from step 3
  ("By the afternoon the artists have moved on to their next jobs"):
  - artist 1 uploads frame 13 and artist 2 fetches it;
  - artist 3 still needs frame 12, and artist 5 still needs colour key 3;
  - artist 4 uploads colour key 4.

  Each has its own words before and after the flight. The morning's flight is marked
  out of date when they move on, as for Level 9's admin (`moves`).

- **The morning happened** (`filesSavedBefore`). Once any Cloudling has moved on, its
  earlier jobs are flown once against the level's starting sky, and what they saved is
  where it was saved. Frame 12 is on `disk-a`, and colour key 3 on `disk-b`. This
  depends only on the level, not on what the player did, so flights stay repeatable,
  and the reference solution works on its own.
- **Copying a disk across** (`copiesDiskToSharedFolder` on an instance). The server's
  card offers "Copy the files on disk-a into studio-files" once its shared folder is a
  file system, with a note on rsync and DataSync. Before each flight, a server set to
  copy adds its disk's files to the file system, if its NFS connection opens both ways
  (`sharedFolderReachable`).
  - It needs both servers: the load balancer sends the artist who needs frame 12 to
    server B, and the one who needs colour key 3 to server A. So frame 12 has to come
    across from server A's disk, and colour key 3 from server B's.
  - Setting a server back to its own disk clears the copy.
- **Narrator step 3** says to set each server's shared folder and copy its disk across,
  "so the morning's work comes too". The copy is hinted; the network rules and the
  second mount target are still left to infer. A read of a file still on a disk says
  so: "It is still only on "disk-a", "Asset server A"'s own disk: nobody has copied it
  into "studio-files"." If the server was set to copy but its connection was refused,
  the read says that instead.
- **Step 1** now opens "Shared Ground, Tokyo, one winter morning".

**Added the same evening** (Simon, after finishing the level). "Green kite: still needs
colour key 3 to paint the backgrounds" should say it has it, once it has. And "What you
learned … Surviving the loss of an Availability Zone" was "a bit of a stretch": no zone
goes down, the lesson is data not being shared.

- **Labels follow the result.** A kite's `labelAfter` (and its job's) gives the trace's
  label once it has landed: "has frame 12 at last, for the in-betweens", "uploaded
  storyboard frame 13", or "couldn't …" when it failed.
- **What you learned:**
  - EBS volume;
  - EFS file system;
  - a new card, "Moving files to shared storage" (rsync from each server, DataSync and
    its EBS limit, copy before switching);
  - Security group;
  - Chaining security groups, which now notes that chaining works outbound too and
    that each end of a connection must agree.

  "Surviving the loss of an Availability Zone" is gone: the EFS card covers why each
  zone gets its own mount target.

**Consequences.**

- **Simplifications.** SIMPLIFICATIONS row 64 now says files are kept between narrator
  steps, not between flights. Row 67 covers the copy: one setting, made before every
  flight, instant. The EFS card says both.
- **Building ahead.** A player who builds ahead before the first flight would see a
  different morning from the one the afternoon assumes. The starting sky decides what
  the morning saved.
- **Tests.**
  - `tests/game/sharedGround.test.ts`: the morning's files, the afternoon's jobs, the
    copy needing a working connection, unticking it, and the full playthrough with the
    copies.
  - The generic level tests run the reference solution with every job moved on.
