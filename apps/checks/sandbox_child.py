"""Install process limits before starting a compiler or learner's program."""
import ctypes as c
import errno
import os
import resource
import sys

lib = c.CDLL("libseccomp.so.2")
lib.seccomp_init.argtypes = [c.c_uint32]
lib.seccomp_init.restype = c.c_void_p
lib.seccomp_syscall_resolve_name.argtypes = [c.c_char_p]
lib.seccomp_rule_add.argtypes = [c.c_void_p, c.c_uint32, c.c_int, c.c_uint]
lib.seccomp_load.argtypes = [c.c_void_p]
lib.seccomp_release.argtypes = [c.c_void_p]

for limit, maximum in (
    (resource.RLIMIT_FSIZE, 32 * 1024 * 1024),
    (resource.RLIMIT_NOFILE, 64),
    (resource.RLIMIT_NPROC, 64),
    (resource.RLIMIT_CORE, 0),
    (resource.RLIMIT_CPU, int(sys.argv[1])),
):
    resource.setrlimit(limit, (maximum, maximum))

context = lib.seccomp_init(0x7FFF0000)  # allow by default, in addition to Docker's policy
if not context:
    sys.exit(125)
# rustc uses anonymous socket pairs to report linker startup failures.
for name in (b"socket", b"setsid", b"setpgid", b"unshare", b"setns", b"ptrace",
             b"process_vm_readv", b"process_vm_writev", b"io_uring_setup"):
    number = lib.seccomp_syscall_resolve_name(name)
    if number >= 0 and lib.seccomp_rule_add(context, 0x00050000 | errno.EPERM, number, 0):
        sys.exit(125)
if lib.seccomp_load(context) != 0:
    sys.exit(125)
lib.seccomp_release(context)
os.execv(sys.argv[2], sys.argv[2:])
