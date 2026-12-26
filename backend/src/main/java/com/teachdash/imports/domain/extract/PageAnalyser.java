package com.teachdash.imports.domain.extract;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.teachdash.common.ApiException;

/** STUB (import-page-analyse): finds and extracts the blocks of a whole imported page. */
@Service
public class PageAnalyser {

	public PageAnalysis analyse(UUID teacherId, UUID importId, int n, UUID courseId, Runnable afterCall) {
		throw new ApiException(HttpStatus.NOT_IMPLEMENTED, "NOT_IMPLEMENTED"); // STUB
	}
}
