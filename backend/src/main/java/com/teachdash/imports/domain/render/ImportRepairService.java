package com.teachdash.imports.domain.render;

import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.teachdash.imports.persistence.ImportFileRepository;

/**
 * Fails the processing imports whose job is over without having ended them: its last attempt was lost, it failed before
 * it took the import, or its row is gone (design D-8). One transaction per import; every instance may run it, since the
 * check is repeated under the row lock.
 */
@Service
public class ImportRepairService {

	private static final Logger log = LoggerFactory.getLogger(ImportRepairService.class);

	private final ImportFileRepository imports;
	private final ImportRenderTransactions transactions;

	ImportRepairService(ImportFileRepository imports, ImportRenderTransactions transactions) {
		this.imports = imports;
		this.transactions = transactions;
	}

	/** Never throws for a database or storage failure; only the class name is logged, the next run tries again. */
	public void run() {
		List<UUID> abandoned;
		try {
			abandoned = imports.processingWithoutLiveJob();
		}
		catch (RuntimeException e) {
			log.warn("Import repair could not look for imports: {}", e.getClass().getSimpleName());
			return;
		}
		for (UUID importId : abandoned) {
			try {
				if (transactions.failAbandoned(importId, ImportRenderHandler.RENDER_FAILED)) {
					log.info("Import {} failed by the repair run, its render job is over", importId);
				}
			}
			catch (RuntimeException e) {
				log.warn("Import repair could not fail import {}: {}", importId, e.getClass().getSimpleName());
			}
		}
	}
}
