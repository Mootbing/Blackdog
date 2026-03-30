"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  Input,
  Spinner,
} from "@blackdog/ui";
import { trpc } from "@/lib/trpc";

interface ShareDialogProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShareDialog({ projectId, open, onOpenChange }: ShareDialogProps) {
  const [copied, setCopied] = useState(false);
  const [editPassword, setEditPassword] = useState("");
  const [editPasswordEnabled, setEditPasswordEnabled] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const utils = trpc.useUtils();

  const createShareLink = trpc.share.createShareLink.useMutation({
    onSuccess: () => {
      utils.share.getShareStats.invalidate({ projectId });
    },
  });

  const revokeShareLink = trpc.share.revokeShareLink.useMutation({
    onSuccess: () => {
      createShareLink.reset();
      setEditPasswordEnabled(false);
      setEditPassword("");
      setPasswordSaved(false);
      utils.share.getShareStats.invalidate({ projectId });
    },
  });

  const setEditPasswordMutation = trpc.share.setEditPassword.useMutation({
    onSuccess: () => {
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 2000);
    },
  });

  const removeEditPasswordMutation = trpc.share.removeEditPassword.useMutation({
    onSuccess: () => {
      setEditPasswordEnabled(false);
      setEditPassword("");
      setPasswordSaved(false);
    },
  });

  const { data: stats } = trpc.share.getShareStats.useQuery(
    { projectId },
    { enabled: open },
  );

  // Check if project already has an edit password via the shared room data
  const { data: sharedRoom } = trpc.share.getSharedRoom.useQuery(
    { shareToken: createShareLink.data?.shareToken ?? "" },
    { enabled: !!createShareLink.data?.shareToken },
  );

  useEffect(() => {
    if (sharedRoom?.project?.hasEditPassword) {
      setEditPasswordEnabled(true);
    }
  }, [sharedRoom?.project?.hasEditPassword]);

  const shareUrl = createShareLink.data?.url;

  const handleCreateLink = () => {
    createShareLink.mutate({ id: projectId });
  };

  const handleRevoke = () => {
    if (confirm("Are you sure you want to revoke this share link? Existing links will stop working.")) {
      revokeShareLink.mutate({ id: projectId });
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveEditPassword = () => {
    if (!editPassword.trim()) return;
    setEditPasswordMutation.mutate({ projectId, password: editPassword.trim() });
  };

  const handleRemoveEditPassword = () => {
    removeEditPasswordMutation.mutate({ projectId });
  };

  const handleToggleEditPassword = (enabled: boolean) => {
    if (!enabled) {
      handleRemoveEditPassword();
    } else {
      setEditPasswordEnabled(true);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share Project</DialogTitle>
          <DialogDescription>
            Create a public link to share your room design with others.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {!shareUrl ? (
            <div className="text-center">
              <p className="text-sm text-[#717171]">
                Generate a shareable link for this project. Anyone with the link
                can view your room design in read-only mode.
              </p>
              <Button
                onClick={handleCreateLink}
                disabled={createShareLink.isPending}
                className="mt-4"
              >
                {createShareLink.isPending && <Spinner size="sm" className="mr-2" />}
                Generate Share Link
              </Button>
            </div>
          ) : (
            <>
              {/* Share URL */}
              <div>
                <label className="block text-sm font-medium text-[#222222]">
                  Share URL
                </label>
                <div className="mt-1 flex gap-2">
                  <Input value={shareUrl} readOnly className="flex-1 text-sm" />
                  <Button variant="outline" onClick={handleCopy}>
                    {copied ? "Copied!" : "Copy"}
                  </Button>
                </div>
              </div>

              {/* Edit Password */}
              <div className="rounded-lg border border-border p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-medium text-[#222222]">
                      Edit Access
                    </h4>
                    <p className="mt-0.5 text-xs text-[#717171]">
                      Set a password to let others edit this project
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editPasswordEnabled}
                    onClick={() => handleToggleEditPassword(!editPasswordEnabled)}
                    className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      editPasswordEnabled ? "bg-[#222222]" : "bg-gray-200"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        editPasswordEnabled ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {editPasswordEnabled && (
                  <div className="mt-3 space-y-2">
                    <div className="flex gap-2">
                      <Input
                        type="text"
                        placeholder="Enter edit password"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        className="flex-1 text-sm"
                      />
                      <Button
                        size="sm"
                        onClick={handleSaveEditPassword}
                        disabled={!editPassword.trim() || setEditPasswordMutation.isPending}
                      >
                        {setEditPasswordMutation.isPending && (
                          <Spinner size="sm" className="mr-1" />
                        )}
                        {passwordSaved ? "Saved!" : sharedRoom?.project?.hasEditPassword ? "Update" : "Set"}
                      </Button>
                    </div>
                    <p className="text-[11px] text-[#999]">
                      Anyone with this link and the password can fully edit your project.
                      {sharedRoom?.project?.hasEditPassword && " Changing the password will revoke existing edit sessions."}
                    </p>
                  </div>
                )}
              </div>

              {/* Stats */}
              {stats && (
                <div className="rounded-lg bg-[#f7f7f7] p-4">
                  <h4 className="text-sm font-medium text-[#222222]">
                    Share Analytics
                  </h4>
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-2xl font-bold text-[#222222]">
                        {stats.totalViews}
                      </p>
                      <p className="text-xs text-[#717171]">Views</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-[#222222]">
                        {stats.uniqueVisitors}
                      </p>
                      <p className="text-xs text-[#717171]">Unique Visitors</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-[#222222]">
                        {stats.totalItemClicks}
                      </p>
                      <p className="text-xs text-[#717171]">Item Clicks</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-[#222222]">
                        {stats.totalAddToCarts}
                      </p>
                      <p className="text-xs text-[#717171]">Add to Carts</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Revoke */}
              <div className="border-t border-border pt-4">
                <Button
                  variant="outline"
                  onClick={handleRevoke}
                  disabled={revokeShareLink.isPending}
                  className="text-destructive hover:bg-destructive/5"
                >
                  {revokeShareLink.isPending && (
                    <Spinner size="sm" className="mr-2" />
                  )}
                  Revoke Share Link
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
