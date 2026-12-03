"""Throwaway Windows OS lease: every managed-thread mutation must hold this lease.

No desktop/imported thread is eligible. A private managed registry is required in
the eventual product; passing managed=True here is only for the isolated probe.
"""
import hashlib, msvcrt, pathlib

class Lease:
    def __init__(self, directory, thread_id, managed):
        if not managed:
            raise PermissionError('IMPORTED_THREAD_READ_ONLY')
        path=pathlib.Path(directory)/('writer-'+hashlib.sha256(thread_id.encode()).hexdigest()+'.lock')
        self.file=path.open('a+b')
        self.file.write(b'0'); self.file.flush(); self.file.seek(0)
        try:
            msvcrt.locking(self.file.fileno(),msvcrt.LK_NBLCK,1)
        except OSError:
            self.file.close()
            raise PermissionError('THREAD_WRITER_CONFLICT')
        self.pending={}
    def register(self, message):
        key=message['id'];p=message['params']
        if key in self.pending: raise ValueError('DUPLICATE_REQUEST')
        self.pending[key]=(p['threadId'],p['turnId'])
    def consume(self,key,thread_id,turn_id):
        if self.pending.get(key)!=(thread_id,turn_id):
            raise ValueError('STALE_OR_MISMATCHED_REQUEST')
        del self.pending[key]
    def close(self):
        if not self.file.closed:
            self.file.seek(0);msvcrt.locking(self.file.fileno(),msvcrt.LK_UNLCK,1);self.file.close()

if __name__=='__main__':
    import sys
    try:
        lease=Lease(sys.argv[1],sys.argv[2],True)
        print('acquired',flush=True)
        sys.stdin.readline()
        lease.close()
    except PermissionError as e:
        print(str(e),flush=True);sys.exit(2)
