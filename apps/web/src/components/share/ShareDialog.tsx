"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
  const utils = trpc.useUtils();

  const createShareLink = trpc.share.createShareLink.useMutation({
    onSuccess: () => {
      utils.share.getShareStats.invalidate({ projectId });
    },
  });

  const revokeShareLink = trpc.share.revokeShareLink.useMutation({
    onSuccess: () => {
      createShareLink.reset();
      utils.share.getShareStats.invalidate({ projectId });
    },
  });

  const { data: stats } = trpc.share.getShareStats.useQuery(
    { projectId },
    { enabled: open },
  );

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
              <p className="text-sm text-gray-600 dark:text-gray-400">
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
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Share URL
                </label>
                <div className="mt-1 flex gap-2">
                  <Input value={shareUrl} readOnly className="flex-1 text-sm" />
                  <Button variant="outline" onClick={handleCopy}>
                    {copied ? "Copied!" : "Copy"}
                  </Button>
                </div>
              </div>

              {/* Stats */}
              {stats && (
                <div className="rounded-lg bg-gray-50 dark:bg-gray-800/50 p-4">
                  <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Share Analytics
                  </h4>
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                        {stats.totalViews}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Views</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                        {stats.uniqueVisitors}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Unique Visitors</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                        {stats.totalItemClicks}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Item Clicks</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                        {stats.totalAddToCarts}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Add to Carts</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Revoke */}
              <div className="border-t border-border dark:border-gray-700 pt-4">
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
