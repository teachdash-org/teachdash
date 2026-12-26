package com.teachdash.imports.domain.render;

import org.springframework.stereotype.Component;

import com.teachdash.jobs.domain.JobContext;
import com.teachdash.jobs.domain.JobHandler;

/** STUB (#548): the job that renders a PDF import. It returns at once, so the job ends done and nothing changes. */
@Component
public class ImportRenderHandler implements JobHandler {

	public static final String TYPE = "import.render";

	@Override
	public String type() {
		return TYPE;
	}

	@Override
	public void handle(JobContext ctx) {
	}
}
