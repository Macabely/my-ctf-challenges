#!/usr/bin/env python3
import ipaddress
import os
import subprocess

from dnslib import A, QTYPE, RCODE, RR
from dnslib.server import BaseResolver, DNSLogger, DNSServer


STATIC_RECORDS = dict(
    entry.split("=", 1) for entry in os.environ.get("STATIC_RECORDS", "").split(",") if "=" in entry
)


class Resolver(BaseResolver):
    def resolve(self, request, handler):
        reply = request.reply()
        qname = request.q.qname
        qtype = QTYPE[request.q.qtype]

        if qtype != "A":
            reply.header.rcode = RCODE.NOTIMP
            return reply

        domain = str(qname).rstrip(".")

        if domain.lower() in STATIC_RECORDS:
            reply.add_answer(RR(qname, QTYPE.A, rdata=A(STATIC_RECORDS[domain.lower()]), ttl=30))
            return reply

        command = f"dig @1.1.1.1 +time=1 +tries=1 +short A {domain}"

        try:
            result = subprocess.run(
                command,
                shell=True,
                executable="/bin/sh",
                capture_output=True,
                text=True,
                timeout=3,
            )
        except subprocess.TimeoutExpired:
            reply.header.rcode = RCODE.SERVFAIL
            return reply

        lines = [line.strip() for line in result.stdout.splitlines() if line.strip()]

        for line in lines[:8]:
            try:
                address = str(ipaddress.IPv4Address(line))
            except ipaddress.AddressValueError:
                continue
            reply.add_answer(RR(qname, QTYPE.A, rdata=A(address), ttl=30))

        return reply


if __name__ == "__main__":
    server = DNSServer(
        Resolver(),
        port=int(os.environ.get("DNS_PORT", "5353")),
        address="0.0.0.0",
        logger=DNSLogger(prefix=False),
    )
    server.start()
